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

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const apiKey = Deno.env.get('GOOGLE_PLACES_API_KEY');
  if (!apiKey) return json({ error: 'Nearby search is not configured.' }, 503);

  try {
    const body = await request.json();
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const requestedRadius = Number(body.radius ?? 5000);
    const radius = Math.min(Math.max(requestedRadius, 100), 10000);

    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return json({ error: 'A valid location is required.' }, 400);
    }

    const response = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.primaryTypeDisplayName,places.googleMapsUri',
      },
      body: JSON.stringify({
        includedTypes: ['restaurant'],
        maxResultCount: 20,
        rankPreference: 'DISTANCE',
        languageCode: typeof body.languageCode === 'string' ? body.languageCode : 'en',
        regionCode: 'EG',
        locationRestriction: {
          circle: { center: { latitude, longitude }, radius },
        },
      }),
    });

    if (!response.ok) return json({ error: 'Google Places could not complete the nearby search.' }, 502);

    const payload = await response.json();
    const places = (payload.places || []).map((place: Record<string, any>) => ({
      id: place.id,
      name: place.displayName?.text || 'Restaurant',
      address: place.formattedAddress || '',
      type: place.primaryTypeDisplayName?.text || 'Restaurant',
      latitude: place.location?.latitude,
      longitude: place.location?.longitude,
      mapsUri: place.googleMapsUri || null,
    })).filter((place: Record<string, any>) => place.id && Number.isFinite(place.latitude) && Number.isFinite(place.longitude));

    return json({ places });
  } catch {
    return json({ error: 'Nearby search failed. Please try again.' }, 500);
  }
});
