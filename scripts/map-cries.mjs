import https from 'https';
import fs from 'fs';

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => resolve(JSON.parse(d)));
    }).on('error', reject);
  });
}

/**
 * Convert a PokéAPI name to the Showdown cry filename (without .mp3).
 * Tries multiple strategies in order.
 */
function toCryName(pokeapiName, cryFiles) {
  const candidates = [];

  // 1) Direct match
  candidates.push(pokeapiName);

  // 2) Strip all hyphens  (mr-mime → mrmime, porygon-z → porygonz)
  candidates.push(pokeapiName.replace(/-/g, ''));

  // 3) Use base name (everything before first hyphen) for form variants
  //    e.g. deoxys-normal → deoxys, giratina-altered → giratina
  const base = pokeapiName.split('-')[0];
  candidates.push(base);

  // 4) Specific manual overrides
  const overrides = {
    'nidoran-f':              'nidoranf',
    'nidoran-m':              'nidoranm',
    'ho-oh':                  'hooh',
    'mr-mime':                'mrmime',
    'mime-jr':                'mimejr',
    'mr-rime':                'mrrime',
    'porygon-z':              'porygonz',
    'type-null':              'typenull',
    'jangmo-o':               'jangmoo',
    'hakamo-o':               'hakamoo',
    'kommo-o':                'kommoo',
    'tapu-koko':              'tapukoko',
    'tapu-lele':              'tapulele',
    'tapu-bulu':              'tapubulu',
    'tapu-fini':              'tapufini',
    'wo-chien':               'wochien',
    'chien-pao':              'chienpao',
    'ting-lu':                'tinglu',
    'chi-yu':                 'chiyu',
    'roaring-moon':           'roaringmoon',
    'iron-valiant':           'ironvaliant',
    'walking-wake':           'walkingwake',
    'gouging-fire':           'gougingfire',
    'raging-bolt':            'ragingbolt',
    'iron-boulder':           'ironboulder',
    'iron-crown':             'ironcrown',
    'iron-leaves':            'ironleaves',
    'iron-treads':            'irontreads',
    'iron-bundle':            'ironbundle',
    'iron-hands':             'ironhands',
    'iron-jugulis':           'ironjugulis',
    'iron-moth':              'ironmoth',
    'iron-thorns':            'ironthorns',
    'brute-bonnet':           'brutebonnet',
    'flutter-mane':           'fluttermane',
    'slither-wing':           'slitherwing',
    'sandy-shocks':           'sandyshocks',
    'scream-tail':            'screamtail',
    'great-tusk':             'greattusk',
    // Form variants → use base form cry
    'deoxys-normal':          'deoxys',
    'wormadam-plant':         'wormadam',
    'giratina-altered':       'giratina',
    'shaymin-land':           'shaymin',
    'basculin-red-striped':   'basculin',
    'darmanitan-standard':    'darmanitan',
    'tornadus-incarnate':     'tornadus',
    'thundurus-incarnate':    'thundurus',
    'landorus-incarnate':     'landorus',
    'keldeo-ordinary':        'keldeo',
    'meloetta-aria':          'meloetta',
    'meowstic-male':          'meowstic',
    'aegislash-shield':       'aegislash',
    'pumpkaboo-average':      'pumpkaboo',
    'gourgeist-average':      'gourgeist',
    'zygarde-50':             'zygarde',
    'oricorio-baile':         'oricorio',
    'lycanroc-midday':        'lycanroc',
    'wishiwashi-solo':        'wishiwashi',
    'minior-red-meteor':      'minior',
    'mimikyu-disguised':      'mimikyu',
    'toxtricity-amped':       'toxtricity',
    'eiscue-ice':             'eiscue',
    'indeedee-male':          'indeedee',
    'morpeko-full-belly':     'morpeko',
    'urshifu-single-strike':  'urshifu',
    'basculegion-male':       'basculegion',
    'enamorus-incarnate':     'enamorus',
    'oinkologne-male':        'oinkologne',
    'maushold-family-of-four':'maushold-four',
    'squawkabilly-green-plumage': 'squawkabilly',
    'palafin-zero':           'palafin',
    'tatsugiri-curly':        'tatsugiri',
    'dudunsparce-two-segment':'dudunsparce',
  };

  if (overrides[pokeapiName]) candidates.unshift(overrides[pokeapiName]);

  for (const c of candidates) {
    if (cryFiles.has(c)) return c;
  }
  return null;
}

async function main() {
  console.log('Fetching Pokémon list from PokéAPI...');
  const data = await get('https://pokeapi.co/api/v2/pokemon?limit=1025&offset=0');
  const pokemon = data.results.map((p, i) => ({ id: i + 1, name: p.name }));

  const cryFiles = new Set(
    fs.readdirSync('public/audio/cries').map(f => f.replace('.mp3', ''))
  );

  const mapping = {};
  const matched = [];
  const missing = [];

  for (const p of pokemon) {
    const cryName = toCryName(p.name, cryFiles);
    const cry = cryName ? cryName + '.mp3' : null;
    mapping[p.id] = { name: p.name, cry };
    if (cry) matched.push(p);
    else missing.push(p);
  }

  fs.writeFileSync('public/data/pokemon-cries-map.json', JSON.stringify(mapping, null, 2));
  console.log(`\nCoverage: ${matched.length}/${pokemon.length} (${((matched.length / pokemon.length) * 100).toFixed(1)}%)`);
  if (missing.length) {
    console.log(`\nStill missing (${missing.length}):`);
    missing.forEach(p => console.log(`  #${p.id} ${p.name}`));
  } else {
    console.log('\nFull coverage!');
  }
}

main();
