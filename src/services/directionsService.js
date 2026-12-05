
const ROUTING_ENDPOINT = 'https://router.project-osrm.org/route/v1/driving';

function isNumericInput(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }

  return (
    typeof value === 'string' &&
    value.trim() !== '' &&
    Number.isFinite(Number(value))
  );
}

function coordinateFrom(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const rawLatitude = value.latitude;
  const rawLongitude = value.longitude;

  if (!isNumericInput(rawLatitude) || !isNumericInput(rawLongitude)) {
    return null;
  }

  const latitude = Number(rawLatitude);
  const longitude = Number(rawLongitude);

  if (
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}

export async function fetchDrivingRoute(
  originValue,
  destinationValue,
  { signal } = {},
) {
  const origin = coordinateFrom(originValue);
  const destination = coordinateFrom(destinationValue);

  if (!origin || !destination) {
    throw new Error(
      'A valid restaurant and delivery address are required to calculate the route.',
    );
  }

  // OSRM expects longitude first, then latitude.
  const url =
    `${ROUTING_ENDPOINT}/` +
    `${origin.longitude},${origin.latitude};` +
    `${destination.longitude},${destination.latitude}` +
    '?overview=full&geometries=geojson';

  const requestOptions = {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  };

  if (signal) {
    requestOptions.signal = signal;
  }

  let response;

  try {
    response = await fetch(url, requestOptions);
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw error;
    }

    throw new Error(
      'Unable to contact the road-routing service. Check your connection and try again.',
    );
  }

  if (!response.ok) {
    throw new Error(
      'The road-routing service is temporarily unavailable.',
    );
  }

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error(
      'The road-routing service returned an invalid response.',
    );
  }

  if (result.code === 'NoRoute') {
    throw new Error(
      'No drivable road route was found between these locations.',
    );
  }

  if (result.code !== 'Ok') {
    throw new Error(
      'The road-routing service could not calculate this route.',
    );
  }

  const route = result.routes?.[0];
  const geometry = route?.geometry;

  if (
    geometry?.type !== 'LineString' ||
    !Array.isArray(geometry.coordinates)
  ) {
    throw new Error('The routing service returned invalid route geometry.');
  }

  // GeoJSON coordinates are [longitude, latitude].
  const coordinates = geometry.coordinates
    .map((pair) => {
      if (
        !Array.isArray(pair) ||
        !isNumericInput(pair[0]) ||
        !isNumericInput(pair[1])
      ) {
        return null;
      }

      const longitude = Number(pair[0]);
      const latitude = Number(pair[1]);

      if (
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        return null;
      }

      return { latitude, longitude };
    })
    .filter(Boolean);

  if (coordinates.length < 2) {
    throw new Error('The routing service returned an incomplete route.');
  }

  return {
    coordinates,
    distanceMeters: Number.isFinite(route.distance)
      ? route.distance
      : null,
    durationSeconds: Number.isFinite(route.duration)
      ? route.duration
      : null,
  };
}
