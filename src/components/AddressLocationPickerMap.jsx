
import { useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import WebView from 'react-native-webview';

const CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

export default function AddressLocationPickerMap({ coordinate, onCoordinateChange }) {
  // Keep the initial map coordinate stable during this component's lifetime.
  const initialCoordinate = useRef(coordinate).current;

  // Generate the Leaflet HTML only once for this map instance.
  // Moving the pin will no longer regenerate the entire HTML document.
  const html = useMemo(() => {
    const center = JSON.stringify(initialCoordinate).replace(/</g, '\\u003c');

    return `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<link rel="stylesheet" href="${CSS}"/>
<style>
html, body, #map {
  height: 100%;
  width: 100%;
  margin: 0;
  padding: 0;
}

.selected-pin {
  width: 24px;
  height: 24px;
  border-radius: 50% 50% 50% 0;
  background: #c2410c;
  border: 3px solid white;
  box-shadow: 0 1px 5px #334155;
  transform: rotate(-45deg);
}
</style>
</head>
<body>

<div id="map"></div>

<script src="${JS}"></script>

<script>
(function() {
  const initial = ${center};

  const map = L.map('map', {
    zoomControl: true
  }).setView(
    [initial.latitude, initial.longitude],
    16
  );

  L.tileLayer('${TILES}', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);

  const icon = L.divIcon({
    className: '',
    html: '<div class="selected-pin"></div>',
    iconSize: [30, 30],
    iconAnchor: [15, 30]
  });

  const marker = L.marker(
    [initial.latitude, initial.longitude],
    {
      icon: icon,
      draggable: true
    }
  ).addTo(map);

  function send(latlng) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(
        JSON.stringify({
          type: 'coordinate',
          latitude: latlng.lat,
          longitude: latlng.lng
        })
      );
    }
  }

  // Update the selected location when the orange pin is dragged.
  marker.on('dragend', function(event) {
    send(event.target.getLatLng());
  });

  // Allow the user to tap anywhere on the map to move the pin.
  map.on('click', function(event) {
    marker.setLatLng(event.latlng);
    send(event.latlng);
  });
})();
</script>

</body>
</html>`;
  }, [initialCoordinate]);

  // Keep the WebView source object stable as well.
  const source = useMemo(() => ({ html }), [html]);

  return (
    <WebView
      originWhitelist={['*']}
      source={source}
      style={styles.map}
      javaScriptEnabled
      domStorageEnabled
      onMessage={(event) => {
        try {
          const message = JSON.parse(event.nativeEvent.data);

          if (message.type === 'coordinate') {
            onCoordinateChange?.({
              latitude: message.latitude,
              longitude: message.longitude
            });
          }
        } catch {
          // Ignore invalid WebView messages.
        }
      }}
      accessibilityLabel="Select delivery location on OpenStreetMap"
    />
  );
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
    minHeight: 280,
    backgroundColor: '#f1f5f9'
  }
});
