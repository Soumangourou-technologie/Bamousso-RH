// Fond de carte : Mapbox si la clé est configurée, sinon OpenStreetMap (gratuit, sans clé).
// Sans cette solution de secours, une clé absente donne une carte entièrement grise.
const mapboxToken = (import.meta.env.VITE_MAPBOX_TOKEN as string | undefined)?.trim();

export const mapTiles = mapboxToken
  ? {
      url: `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/256/{z}/{x}/{y}@2x?access_token=${mapboxToken}`,
      attribution: '&copy; <a href="https://www.mapbox.com/about/maps/">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 20,
    }
  : {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    };
