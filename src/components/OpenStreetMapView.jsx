
import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import WebView from 'react-native-webview';

const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function createHtml({
  markers,
  userLocation,
  routeCoordinates,
  routeColor,
  center,
  zoom,
  interactive,
  animateDeliveryRider,
  deliveryDurationMs,
}) {
  const payload = safeJson({
    markers,
    userLocation,
    routeCoordinates,
    routeColor,
    center,
    zoom,
    interactive,
    animateDeliveryRider,
    deliveryDurationMs,
  });

  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />

<link rel="stylesheet" href="${LEAFLET_CSS}" />

<style>
html,
body,
#map {
  height: 100%;
  width: 100%;
  margin: 0;
  padding: 0;
  background: #f1f5f9;
}

.leaflet-control-attribution {
  font-size: 9px;
}

.pin {
  width: 18px;
  height: 18px;
  border: 3px solid #fff;
  border-radius: 50%;
  box-shadow: 0 1px 5px #334155;
  background: #ea580c;
}

.user-pin {
  background: #2563eb;
}

.destination-pin {
  background: #16834a;
}

/* Simulated delivery motorcycle */
.delivery-rider-icon {
  width: 40px;
  height: 40px;
  box-sizing: border-box;
  border-radius: 50%;
  background: #ffffff;
  border: 2px solid #2563eb;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: system-ui, sans-serif;
  font-size: 23px;
  line-height: 1;
}
</style>
</head>

<body>
<div id="map"></div>

<script src="${LEAFLET_JS}"></script>

<script>
(function () {
  const cfg = ${payload};

  const map = L.map('map', {
    zoomControl: cfg.interactive,
    scrollWheelZoom: cfg.interactive,
    dragging: cfg.interactive,
    touchZoom: cfg.interactive,
    doubleClickZoom: cfg.interactive,
    boxZoom: cfg.interactive,
    keyboard: cfg.interactive
  }).setView(
    [cfg.center.latitude, cfg.center.longitude],
    cfg.zoom
  );

  const tiles = L.tileLayer('${TILE_URL}', {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  });

  tiles.on('load', function () {
    window.ReactNativeWebView &&
      window.ReactNativeWebView.postMessage(
        JSON.stringify({ type: 'loaded' })
      );
  });

  tiles.addTo(map);

  const bounds = [];

  function pin(className) {
    return L.divIcon({
      className: '',
      html: '<div class="pin ' + className + '"></div>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });
  }

  // Restaurant and destination markers.
  (cfg.markers || []).forEach(function (item) {
    const position = [
      item.coordinate.latitude,
      item.coordinate.longitude
    ];

    bounds.push(position);

    const marker = L.marker(position, {
      icon: pin(
        item.kind === 'destination'
          ? 'destination-pin'
          : ''
      )
    }).addTo(map);

    if (item.title) {
      marker.bindPopup(String(item.title));
    }

    if (item.id !== undefined) {
      marker.on('click', function () {
        window.ReactNativeWebView &&
          window.ReactNativeWebView.postMessage(
            JSON.stringify({
              type: 'markerPressed',
              id: item.id
            })
          );
      });
    }
  });

  // Current user location, if provided.
  if (cfg.userLocation) {
    const position = [
      cfg.userLocation.latitude,
      cfg.userLocation.longitude
    ];

    bounds.push(position);

    L.marker(position, {
      icon: pin('user-pin')
    })
      .addTo(map)
      .bindPopup('Your location');
  }

  // Validate and prepare the road route.
  const routeLine = (cfg.routeCoordinates || [])
    .map(function (point) {
      if (!point) return null;

      const rawLatitude = point.latitude;
      const rawLongitude = point.longitude;

      if (
        rawLatitude === null ||
        rawLatitude === undefined ||
        rawLongitude === null ||
        rawLongitude === undefined ||
        String(rawLatitude).trim() === '' ||
        String(rawLongitude).trim() === ''
      ) {
        return null;
      }

      const latitude = Number(rawLatitude);
      const longitude = Number(rawLongitude);

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        return null;
      }

      return [latitude, longitude];
    })
    .filter(Boolean);

  // Draw the existing blue road-following route.
  if (routeLine.length > 1) {
    routeLine.forEach(function (position) {
      bounds.push(position);
    });

    const safeRouteColor =
      /^#[0-9a-fA-F]{6}$/.test(cfg.routeColor || '')
        ? cfg.routeColor
        : '#2563eb';

    L.polyline(routeLine, {
      color: safeRouteColor,
      weight: 5,
      opacity: 0.9
    }).addTo(map);
  }

  // Animate the simulated motorcycle along the actual road geometry.
  if (
    cfg.animateDeliveryRider &&
    routeLine.length > 1
  ) {
    // Calculate cumulative road distance at each route point.
    const cumulativeDistances = [0];

    for (let i = 1; i < routeLine.length; i++) {
      const previous = L.latLng(routeLine[i - 1]);
      const current = L.latLng(routeLine[i]);

      const segmentDistance = previous.distanceTo(current);

      cumulativeDistances.push(
        cumulativeDistances[i - 1] + segmentDistance
      );
    }

    const totalDistance =
      cumulativeDistances[cumulativeDistances.length - 1];

    if (Number.isFinite(totalDistance) && totalDistance > 0) {
      const riderIcon = L.divIcon({
        className: '',
        html:
          '<div class="delivery-rider-icon" ' +
          'aria-label="Simulated delivery motorcycle">🏍️</div>',
        iconSize: [44, 44],
        iconAnchor: [22, 22]
      });

      // Start at the restaurant.
      const rider = L.marker(routeLine[0], {
        icon: riderIcon,
        zIndexOffset: 1000,
        interactive: false,
        keyboard: false
      }).addTo(map);

      const requestedDuration = Number(cfg.deliveryDurationMs);

      const duration = Number.isFinite(requestedDuration) &&
        requestedDuration > 0
        ? Math.min(Math.max(requestedDuration, 3000), 60000)
        : 10000;

      let startTime = null;
      let arrivalSent = false;

      function animateRider(timestamp) {
        if (startTime === null) {
          startTime = timestamp;
        }

        const elapsed = timestamp - startTime;

        const progress = Math.min(
          Math.max(elapsed / duration, 0),
          1
        );

        const travelledDistance = progress * totalDistance;

        // Locate the route segment containing the current position.
        let segmentIndex = 1;

        while (
          segmentIndex < cumulativeDistances.length - 1 &&
          cumulativeDistances[segmentIndex] < travelledDistance
        ) {
          segmentIndex++;
        }

        const segmentStartDistance =
          cumulativeDistances[segmentIndex - 1];

        const segmentLength =
          cumulativeDistances[segmentIndex] -
          segmentStartDistance;

        const segmentProgress = segmentLength > 0
          ? Math.min(
              Math.max(
                (travelledDistance - segmentStartDistance) /
                  segmentLength,
                0
              ),
              1
            )
          : 0;

        const start = routeLine[segmentIndex - 1];
        const end = routeLine[segmentIndex];

        // Interpolate along the current road segment.
        const latitude =
          start[0] + (end[0] - start[0]) * segmentProgress;

        const longitude =
          start[1] + (end[1] - start[1]) * segmentProgress;

        rider.setLatLng([latitude, longitude]);

        if (progress < 1) {
          requestAnimationFrame(animateRider);
        } else {
          // Stop exactly on the customer's destination.
          rider.setLatLng(routeLine[routeLine.length - 1]);

          // Notify React Native once the journey is complete.
          if (!arrivalSent) {
            arrivalSent = true;

            if (
              window.ReactNativeWebView &&
              typeof window.ReactNativeWebView.postMessage === 'function'
            ) {
              window.ReactNativeWebView.postMessage(
                JSON.stringify({
                  type: 'deliveryArrived'
                })
              );
            }
          }
        }
      }

      // Begin the movement.
      requestAnimationFrame(animateRider);
    }
  }

  // Fit the map around the route and its markers.
  if (bounds.length > 1) {
    map.fitBounds(bounds, {
      padding: [28, 28],
      maxZoom: 15
    });
  } else if (bounds.length === 1) {
    map.setView(bounds[0], cfg.zoom);
  }

  // Preserve existing map interactions.
  map.on('click', function () {
    window.ReactNativeWebView &&
      window.ReactNativeWebView.postMessage(
        JSON.stringify({ type: 'mapPressed' })
      );
  });
})();
</script>
</body>
</html>`;
}

export default function OpenStreetMapView({
  markers = [],
  userLocation = null,
  routeCoordinates = [],
  routeColor = '#ea5800',
  center,
  zoom = 14,
  interactive = true,
  animateDeliveryRider = false,
  deliveryDurationMs = 10000,
  onMarkerPress,
  onMapPress,
  onLoad,
  onError,
  onDeliveryArrived,
}) {
  const html = useMemo(
    () =>
      createHtml({
        markers,
        userLocation,
        routeCoordinates,
        routeColor,
        center,
        zoom,
        interactive,
        animateDeliveryRider,
        deliveryDurationMs,
      }),
    [
      markers,
      userLocation,
      routeCoordinates,
      routeColor,
      center,
      zoom,
      interactive,
      animateDeliveryRider,
      deliveryDurationMs,
    ],
  );

  // Keep the WebView source stable while the HTML is unchanged.
  const source = useMemo(() => ({ html }), [html]);

  const handleMessage = (event) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);

      if (message.type === 'loaded') {
        onLoad?.();
      } else if (message.type === 'markerPressed') {
        onMarkerPress?.(message.id);
      } else if (message.type === 'mapPressed') {
        onMapPress?.();
      } else if (message.type === 'deliveryArrived') {
        onDeliveryArrived?.();
      } else if (message.type === 'error') {
        onError?.();
      }
    } catch {
      onError?.();
    }
  };

  return (
    <WebView
      originWhitelist={['*']}
      source={source}
      style={styles.map}
      javaScriptEnabled
      domStorageEnabled
      onMessage={handleMessage}
      onError={onError}
      accessibilityLabel="OpenStreetMap map"
    />
  );
}

const styles = StyleSheet.create({
  map: {
    flex: 1,
    backgroundColor: '#f1f5f9',
  },
});
