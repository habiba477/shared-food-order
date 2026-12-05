const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function buildAddress(tags: Record<string, string> = {}) {
  const full = tags['addr:full'];
  if (full) return full;

  return [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] || tags['addr:neighbourhood'],
    tags['addr:city'],
  ].filter(Boolean).join(', ');
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  try {
    const body = await request.json();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const requestedRadius = Number(body.radius ?? 5000);
    const radius = Math.min(Math.max(requestedRadius, 100), 10000);

    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return json({ error: 'A valid location is required.' }, 400);
    }
    const query = `[out:json][timeout:25];(node["amenity"="restaurant"](around:${radius},${latitude},${longitude});way["amenity"="restaurant"](around:${radius},${latitude},${longitude});relation["amenity"="restaurant"](around:${radius},${latitude},${longitude}););out center tags;`;
    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'Accept': 'application/json',
        'User-Agent': 'AkeelaMobile/1.0 (OSM nearby restaurant discovery)',
      },
      body: new URLSearchParams({ data: query }),
    });

    if (!response.ok) {
      return json({ error: 'OpenStreetMap nearby search is temporarily unavailable.' }, 502);
    }

    const payload = await response.json();
    const elements = Array.isArray(payload.elements) ? payload.elements : [];
    const places = elements.map((element: Record<string, any>) => {
      const tags = element.tags || {};
      const point = element.type === 'node' ? element : element.center;
      const name = tags.name || tags['name:en'] || tags['name:ar'] || 'Restaurant';
      const cuisine = typeof tags.cuisine === 'string'
        ? tags.cuisine.split(';').map((item: string) => item.trim()).filter(Boolean).join(', ')
        : 'Restaurant';

      return {
        id: `${element.type}-${element.id}`,
        name,
        address: buildAddress(tags),
        type: cuisine || 'Restaurant',
        latitude: point?.lat,
        longitude: point?.lon,
        mapsUri: Number.isFinite(point?.lat) && Number.isFinite(point?.lon)
          ? `https://www.openstreetmap.org/?mlat=${point.lat}&mlon=${point.lon}#map=17/${point.lat}/${point.lon}`
          : null,
      };
    }).filter((place: Record<string, any>) => place.id && Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
    const uniquePlaces = Array.from(new Map(places.map((place: Record<string, any>) => [place.id, place])).values()).slice(0, 20);
    return json({ places: uniquePlaces });
  } catch {
    return json({ error: 'Nearby search failed. Please try again.' }, 500);
  }
});
