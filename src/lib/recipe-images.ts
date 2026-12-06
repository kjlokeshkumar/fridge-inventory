/**
 * Authentic Sourashtra Culinary Food Photography.
 *
 * 100% Local, Verified Culinary Imagery.
 * Strictly ZERO external unvetted scrapers and ZERO generic stock photos.
 * All recipe imagery is stored locally in /images/recipes/{id}.jpg
 * directly representing authentic Sourashtra & Madurai culinary preparation.
 */

// Registry of verified authentic recipe images stored in /public/images/recipes/
const RECIPE_IMAGE_MAP: Record<string, string> = {
  // 1. Ounty & Kolkar (Tangy Gravies)
  'thakkali-ounty': '/images/recipes/thakkali_ounty_curry.jpg',
  'losan-kolkar': '/images/recipes/losan_kolkar.jpg',
  'koduk-ounty': '/images/recipes/koduk_ounty.jpg',
  'dheim-ounty': '/images/recipes/dheim-ounty.jpg',
  'mithi-kolkar': '/images/recipes/mithi-kolkar.jpg',
  'bela-ounty': '/images/recipes/bela-ounty.jpg',

  // 2. Budith, Losto & Chutneys
  'vangi-budith': '/images/recipes/vangi-budith.jpg',
  'pudina-kothmir-losto': '/images/recipes/pudina_kothmir_losto.jpg',
  'kothmir-losto': '/images/recipes/kothmir-losto.jpg',
  'sourashtra-losto': '/images/recipes/sourashtra-losto.jpg',
  'polte-bhajji': '/images/recipes/polte_bhajji.jpg',
  'nellika-rubbin': '/images/recipes/nellika-rubbin.jpg',
  'alla-chutni': '/images/recipes/alla-chutni.jpg',
  'kandha-chutney': '/images/recipes/kandha-chutney.jpg',
  'thakkali-chutney': '/images/recipes/thakkali-chutney.jpg',
  'koththamalli-chutney': '/images/recipes/koththamalli-chutney.jpg',
  'mixture-chutney': '/images/recipes/mixture-chutney.jpg',
  'pudalangai-kootu': '/images/recipes/pudalangai-kootu.jpg',

  // 3. Ambat & Pitla (Rich Stews & Curries)
  'beans-batata-ambat': '/images/recipes/beans-batata-ambat.jpg',
  'kachchana-ambat': '/images/recipes/kachchana_ambat.jpg',
  'mula-ambat': '/images/recipes/mula-ambat.jpg',
  'nalar-doodh-ounty': '/images/recipes/nalar-doodh-ounty.jpg',
  'pavakkai-vangi-pitla': '/images/recipes/pavakkai-vangi-pitla.jpg',
  'vangi-pitla': '/images/recipes/vangi_budith.jpg',
  'kajali-ambat': '/images/recipes/kajali-ambat.jpg',
  'meal-maker-ambat': '/images/recipes/meal-maker-ambat.jpg',
  'cauliflower-kulambu': '/images/recipes/cauliflower-kulambu.jpg',

  // 4. Pilchar & Charu (Rasam & Broths)
  'joman-pilchar': '/images/recipes/joman_pilchar_rasam.jpg',
  'bhajji-keerai-charu': '/images/recipes/bhajji-keerai-charu.jpg',

  // 5. Bhaath & Pongal (Rice Specialties)
  'ambat-bhaath': '/images/recipes/ambat_bhaath.jpg',
  'mudha-ambat-bhaath': '/images/recipes/ambat-bhaath.jpg',
  'mudha-pongal': '/images/recipes/mudha-pongal.jpg',
  'serki-bhaath-gullu-pongal': '/images/recipes/serki-bhaath.jpg',
  'gullu-pongal': '/images/recipes/serki-bhaath-gullu-pongal.jpg',
  'limbu-thoop-mhuri-pongal': '/images/recipes/limbu-pongal.jpg',
  'thoop-pongal': '/images/recipes/mudha_pongal.jpg',
  'mhuri-pongal': '/images/recipes/mhuri-pongal.jpg',
  'serki-bhaath': '/images/recipes/serki-bhaath.jpg',
  'limbu-pongal': '/images/recipes/limbu-pongal.jpg',
  'thakkali-pongal': '/images/recipes/thakkali-pongal.jpg',
  'madurai-biryani': '/images/recipes/madurai-biryani.jpg',

  // 6. Sambar (Lentil Stews)
  'sengu-vangi-batata-sambar': '/images/recipes/sengu_vangi_batata_sambar.jpg',
  'neelambela-sambar': '/images/recipes/neelambela-sambar.jpg',

  // 7. Bhairi, Appam, Tiffin & Traditional Sweets
  'dosa-diido': '/images/recipes/dosa-diido.jpg',
  'poori-masala': '/images/recipes/poori-masala.jpg',
  'pangarapaan-nalar-bhairi': '/images/recipes/pangarapaan_nalar_bhairi.jpg',
  'nalar-bhairi': '/images/recipes/pangarapaan-nalar-bhairi.jpg',
  'loni-karupatti-appam': '/images/recipes/loni-karupatti-appam.jpg',
  'kenni-paes': '/images/recipes/kenni-paes.jpg',
  'thengai-pooranam-dhowlo': '/images/recipes/thengai-pooranam-dhowlo.jpg',
  'madurai-halwa': '/images/recipes/madurai-halwa.jpg',
  'boondi-laddu': '/images/recipes/boondi-laddu.jpg',
  'semiya-kesari': '/images/recipes/semiya-kesari.jpg',
  'madurai-phalar-diido-base': '/images/recipes/soft-phalar-idli.jpg',
  'crispy-diido-dosa': '/images/recipes/dosa-diido.jpg',
  'madurai-phulka-idiyappam-base': '/images/recipes/phulka-chappathi.jpg',

  // 8. Non-Veg Ounty, Chaino & Kodhi
  'polte-chaino': '/images/recipes/polte-chaino.jpg',
  'chaino-kolkar': '/images/recipes/chaino-kolkar.jpg',
  'sugi-pilchar-bhurko-chicken-varuval': '/images/recipes/sugi-pilchar-bhurko-chicken-varuval.jpg',
  'jaleela-koli-ounty': '/images/recipes/jaleela-koli-ounty.jpg',
  'meen-karuvadu-kodhi': '/images/recipes/meen-karuvadu-kodhi.jpg',
  'karuvadu-kodhi': '/images/recipes/meen-karuvadu-kodhi.jpg',
  'anda-ounty': '/images/recipes/anda-ounty.jpg',
  'anda-curry-gravy': '/images/recipes/anda-curry-gravy.jpg',
  'egg-masala-roast': '/images/recipes/egg-masala-roast.jpg',

  // 9. Curated Studio Photography Mapped to Canonical YouTube IDs (Zero Collisions)
  'yt-cH4TboeFnKM': '/images/recipes/kovil-puliyodharai.jpg',
  'yt-i6qHdvVFX4s': '/images/recipes/variety-rice-platter.jpg',
  'yt-tLjjax6kRLU': '/images/recipes/anda-curry-gravy.jpg',
  'yt-X3RBvxeoQfY': '/images/recipes/egg-masala-roast.jpg',
  'yt-gRlscOfkXk8': '/images/recipes/neelambela-sambar.jpg',
  'yt-gvL7Ok-YzkU': '/images/recipes/pudalangai-kootu.jpg',
  'yt-6Dt-xmDvgPY': '/images/recipes/koththamalli-chutney.jpg',
  'yt-r9q0D7X-FGk': '/images/recipes/mixture-chutney.jpg',
  'yt-EcwwLF1oIf0': '/images/recipes/sengu_vangi_batata_sambar.jpg',
  'yt-SkKXo1-HQCg': '/images/recipes/thakkali-chutney.jpg',
  'yt-QyXeai63voQ': '/images/recipes/mula-ambat.jpg',
  'yt-pM3CsN9W5Gw': '/images/recipes/nalar-doodh-ounty.jpg',
  'yt-JrG7U1W5G2s': '/images/recipes/madurai-biryani.jpg',
  'yt-4mDsCX9jty4': '/images/recipes/madurai-halwa.jpg',
  'yt-9pavUxbAO-Y': '/images/recipes/boondi-laddu.jpg',
  'yt-8Dt666JZPxA': '/images/recipes/semiya-kesari.jpg',
  'yt-d0VeTZTPISo': '/images/recipes/sourashtra-losto.jpg',
  'yt-YTP87QaV6XM': '/images/recipes/poori-masala.jpg'
};

const MAXRES_YT_IDS = new Set([
  'Qws68YEaSQY', '2fzJPe6X-iQ', 'OrN9BzhwLOI', 'YhcTc1a_c70', '2sKPRvMeLug',
  'ii69smoPjq4', '4yRD9MKNrFY', 'DZ__jkd1Nfw', '1LoLxkZzLKg', 'UStniXUNxao',
  'khghUDTs8Uw', 'IwZz_IiWDgQ', 'vz3ZD4nTsOc', '2LHcxbI6SCA', 'M4BiUHxuXwQ',
  '-2FbSZ3m7AU', 'yS8c4mbx8sw', 'i6qHdvVFX4s', 'oT5wRszalTc', 'G8F-Zs00noY',
  '7an3SSvAJuE', 'P0Vmioxij28', '_9L-bMSXTAs', 't-x8MTyLowU', 'akz_wjC36VI',
  'cLNoytvhPF4', 'qvkjSYe-jlk', 'a4U48kb4960', 'DYjcxI6df1U', 'Pzt2swZ8MVs',
  'DYSedowYZdc', 'SsYN4xw2tAs', 'dMeRx7PYAu8', 'UuFTCfDSUIY', 'pRApBdMtFGc',
  'IbbEoQKs8-M', 'CZCtuxr-Hz4', 'g2m819dsd-Q', '8oms_BoeOPc', 'gk7G93-kDB8',
  'ys_JG9_ptT8', '7TnwoU5YBHk', '48AYr8gNoBU', '1Gni8_Yxh9E', '--CiSlTNVpc',
  'xUKP3PmIcH0', 'baHd3mfOowQ', 'irgNMP1VXO8', 'G7JaJvUPbhM', '_WKIjM7-knw',
  'IkOO_lwHM4k', 'qnhVaYnznx8', 'A0uKTXq9WMQ', '4zlyuYeVzws', 'M9eOJyvpTB4',
  'jIROGiZxmF0', 'gbExWbozBjQ', 'XpWH_UdCNic', 'Imv9Tq0yN58', 'rsaR4sBXpMo',
  '8RYye1-rDTo', 'L1WEy5YE2fA', 'vx5h8eDoySI', 'psCu0ILsBaY'
]);

const SD_YT_IDS = new Set([
  'pdrVOZQkEcc', 'Y1l-cqfJw7Y', '2HYBuy5bsQo', 'qUkotyTWm88', 'NV7-51C-MDU',
  'QfILOySdFOc', 'cn5vEAeZoaY', 'EGb09UDoayU', 'ehl6uZiREgg', 'MYvlktELnP4',
  'tHFOIwkbSS8', '2em_H_kE3kk', 'tMi2WMmEMH0', 'mxBERUlUnqA', '2Uw_B2Favq0',
  'mWhOxhdqDd8', '6IITw_lJY2Y', 'sB7A-pIdTVk', 'pBmzddzLm50', 'KnSlYCcaSso',
  'k-H-m7pqC3Q', 'RgulA5xVTjU', 'zkCG2SIBKP8', '6dKww-XPZZQ', 'g27sxWL8bfs',
  'DUntILCScAc', 'aCMymcE5i8c', 'pZKEsCFDvfQ', 'JgEL-lVfyL0', '81cORF7vmBQ',
  'GeGWN69IGQQ', 'xX9nusIaqjA', 'JO7DDS04R-Q', '-KCK4m9lYqk', 'Hji_U9xSBv0',
  'ny7c4oF_nSo', 'QOjHbBac6Ks', '0FmgyWIlXr4', 'A9Ci0DTmpHU', 'toNfiquYj7w',
  'P83PTFA_V4U', 'M7P2GJt5C7k', '6Sq9T8DW0ks', 'CafJQB1FyrI'
]);

export function getRecipeImageUrl(recipe?: {
  title?: string;
  name?: string;
  englishSubtitle?: string;
  category?: string;
  id?: string;
  dietaryType?: string;
  youtubeUrl?: string;
}): string {
  if (!recipe) {
    return RECIPE_IMAGE_MAP['ambat-bhaath'];
  }

  // 1. Direct match by recipe ID in curated photography registry
  if (recipe.id && RECIPE_IMAGE_MAP[recipe.id]) {
    return RECIPE_IMAGE_MAP[recipe.id];
  }

  const title = (recipe.title || recipe.name || '').toLowerCase();
  const sub = (recipe.englishSubtitle || '').toLowerCase();
  const category = (recipe.category || '').toLowerCase();
  const fullText = `${title} ${sub}`;

  // 2. Chutneys, Losto & Budith (Checked by category or title, never hijacked by serving notes)
  if (
    category.includes('budith') ||
    category.includes('losto') ||
    category.includes('chutney') ||
    title.includes('chutney') ||
    title.includes('chutni') ||
    title.includes('budith') ||
    title.includes('losto') ||
    title.includes('thovaiyal') ||
    title.includes('thokku')
  ) {
    if (fullText.includes('vangi') || fullText.includes('brinjal') || fullText.includes('eggplant') || fullText.includes('katrika')) {
      return RECIPE_IMAGE_MAP['vangi-budith'];
    }
    if (fullText.includes('koththamalli') || fullText.includes('kothamalli') || fullText.includes('coriander chutn')) {
      return RECIPE_IMAGE_MAP['koththamalli-chutney'];
    }
    if (fullText.includes('mixture')) {
      return RECIPE_IMAGE_MAP['mixture-chutney'];
    }
    if (fullText.includes('thakkali') || fullText.includes('tomato')) {
      return RECIPE_IMAGE_MAP['thakkali-chutney'];
    }
    if (fullText.includes('alla') || fullText.includes('inji') || fullText.includes('ginger')) {
      return RECIPE_IMAGE_MAP['alla-chutni'];
    }
    if (fullText.includes('kandha') || fullText.includes('onion') || fullText.includes('losan') || fullText.includes('garlic')) {
      return RECIPE_IMAGE_MAP['kandha-chutney'];
    }
    if (fullText.includes('nellika') || fullText.includes('amla') || fullText.includes('gooseberry') || fullText.includes('rubbin') || fullText.includes('pickle')) {
      return RECIPE_IMAGE_MAP['nellika-rubbin'];
    }
    if (fullText.includes('keerai') || fullText.includes('spinach') || fullText.includes('polte') || fullText.includes('greens')) {
      return RECIPE_IMAGE_MAP['polte-bhajji'];
    }
    return RECIPE_IMAGE_MAP['pudina-kothmir-losto'];
  }

  // 3. Sambar (Lentil Stews)
  if (category.includes('sambar') || title.includes('sambar') || title.includes('sambhar')) {
    if (fullText.includes('nilam') || fullText.includes('neelam') || fullText.includes('paasi') || fullText.includes('moong')) {
      return RECIPE_IMAGE_MAP['neelambela-sambar'];
    }
    return RECIPE_IMAGE_MAP['sengu-vangi-batata-sambar'];
  }

  // 4. Pilchar & Charu (Rasam & Broths)
  if (
    category.includes('pilchar') ||
    category.includes('charu') ||
    title.includes('rasam') ||
    title.includes('charu') ||
    title.includes('pilchar')
  ) {
    if (fullText.includes('keerai') || fullText.includes('bhajji') || fullText.includes('spinach')) {
      return RECIPE_IMAGE_MAP['bhajji-keerai-charu'];
    }
    return RECIPE_IMAGE_MAP['joman-pilchar'];
  }

  // 5. Bhairi & Appam (Fritters, Tiffin & Sweets)
  if (
    category.includes('bhairi') ||
    category.includes('appam') ||
    category.includes('sweet') ||
    category.includes('snack')
  ) {
    if (title.includes('halwa')) return RECIPE_IMAGE_MAP['madurai-halwa'];
    if (title.includes('laddu') || title.includes('boondi')) return RECIPE_IMAGE_MAP['boondi-laddu'];
    if (title.includes('kesari')) return RECIPE_IMAGE_MAP['semiya-kesari'];
    if (title.includes('payasam') || title.includes('paes') || title.includes('kheer')) return RECIPE_IMAGE_MAP['kenni-paes'];
    if (title.includes('dhowlo') || title.includes('kozhukattai') || title.includes('kandhullo') || title.includes('modak')) {
      return RECIPE_IMAGE_MAP['thengai-pooranam-dhowlo'];
    }
    if (title.includes('appam') || title.includes('karupatti') || title.includes('loni')) {
      return RECIPE_IMAGE_MAP['loni-karupatti-appam'];
    }
    if (/\b(dosa|dosai|diido|uttapam|thosai|appe)\b/i.test(title) || /\badai\b/i.test(title)) {
      return RECIPE_IMAGE_MAP['dosa-diido'];
    }
    if (/\b(poori|puri)\b/i.test(title)) {
      return RECIPE_IMAGE_MAP['poori-masala'];
    }
    if (/\b(bhairi|vada|vadai|bonda|pakoda|pangarapaan|upma)\b/i.test(title)) {
      return RECIPE_IMAGE_MAP['pangarapaan-nalar-bhairi'];
    }
    return RECIPE_IMAGE_MAP['pangarapaan-nalar-bhairi'];
  }

  // 6. Non-Veg Ounty, Chaino & Kodhi
  if (category.includes('non-veg') || recipe.dietaryType === 'Non-Veg' || recipe.dietaryType === 'Eggitarian') {
    if (/\b(anda|eggs?|muttai)\b/i.test(fullText)) {
      if (fullText.includes('roast') || fullText.includes('masala') || fullText.includes('thokku') || fullText.includes('varuval')) {
        return RECIPE_IMAGE_MAP['egg-masala-roast'];
      }
      if (fullText.includes('gravy') || fullText.includes('curry')) {
        return RECIPE_IMAGE_MAP['anda-curry-gravy'];
      }
      return RECIPE_IMAGE_MAP['anda-ounty'];
    }
    if (
      fullText.includes('meen') ||
      fullText.includes('fish') ||
      fullText.includes('karuvadu') ||
      fullText.includes('prawn') ||
      fullText.includes('shrimp') ||
      fullText.includes('thirukkai')
    ) {
      return RECIPE_IMAGE_MAP['meen-karuvadu-kodhi'];
    }
    if (fullText.includes('koli') || fullText.includes('chicken') || fullText.includes('kudi')) {
      if (fullText.includes('varuval') || fullText.includes('roast') || fullText.includes('fry') || fullText.includes('sukka')) {
        return RECIPE_IMAGE_MAP['sugi-pilchar-bhurko-chicken-varuval'];
      }
      return RECIPE_IMAGE_MAP['jaleela-koli-ounty'];
    }
    if (fullText.includes('chaino') || fullText.includes('mutton') || fullText.includes('kari') || fullText.includes('boti')) {
      if (fullText.includes('kolkar') || fullText.includes('curry') || fullText.includes('gravy') || fullText.includes('kulambu') || fullText.includes('ounty')) {
        return RECIPE_IMAGE_MAP['chaino-kolkar'];
      }
      return RECIPE_IMAGE_MAP['polte-chaino'];
    }
    return RECIPE_IMAGE_MAP['polte-chaino'];
  }

  // 7. Bhaath & Pongal (Rice Specialties)
  if (category.includes('bhaath') || category.includes('pongal') || category.includes('rice')) {
    if (/\b(biryani|briyani|pulao|pulav|kuska)\b/i.test(title)) {
      return RECIPE_IMAGE_MAP['madurai-biryani'];
    }
    if (title.includes('mudha') || title.includes('ven pongal')) {
      return RECIPE_IMAGE_MAP['mudha-pongal'];
    }
    if (title.includes('serki') || title.includes('gullu') || title.includes('sweet pongal') || title.includes('sakkarai')) {
      return RECIPE_IMAGE_MAP['serki-bhaath-gullu-pongal'];
    }
    if (title.includes('thakkali') || title.includes('tomato')) {
      return RECIPE_IMAGE_MAP['thakkali-pongal'];
    }
    if (title.includes('limbu') || title.includes('lemon') || title.includes('thoop')) {
      return RECIPE_IMAGE_MAP['limbu-thoop-mhuri-pongal'];
    }
    return RECIPE_IMAGE_MAP['ambat-bhaath'];
  }

  // 8. Ambat & Pitla (Rich Curries)
  if (category.includes('ambat') || category.includes('pitla')) {
    if (fullText.includes('pudalangai') || fullText.includes('pudalangkai') || fullText.includes('snake gourd') || fullText.includes('kootu')) {
      return RECIPE_IMAGE_MAP['pudalangai-kootu'];
    }
    if (fullText.includes('pavakkai') || fullText.includes('bitter gourd') || fullText.includes('pitla')) {
      return RECIPE_IMAGE_MAP['pavakkai-vangi-pitla'];
    }
    if (fullText.includes('beans') || fullText.includes('batata') || fullText.includes('potato') || fullText.includes('urulaikilangu')) {
      return RECIPE_IMAGE_MAP['beans-batata-ambat'];
    }
    if (fullText.includes('cauliflower') || fullText.includes('gobi')) {
      return RECIPE_IMAGE_MAP['cauliflower-kulambu'];
    }
    if (fullText.includes('meal maker') || fullText.includes('soya')) {
      return RECIPE_IMAGE_MAP['meal-maker-ambat'];
    }
    if (fullText.includes('kajali')) {
      return RECIPE_IMAGE_MAP['kajali-ambat'];
    }
    return RECIPE_IMAGE_MAP['kachchana-ambat'];
  }

  // 9. Ounty & Kolkar (Tangy Gravies)
  if (category.includes('ounty') || category.includes('kolkar')) {
    if ((fullText.includes('drumstick') || fullText.includes('drum stick') || fullText.includes('sevvakai') || fullText.includes('sengu')) && (fullText.includes('brinjal') || fullText.includes('vangi') || fullText.includes('batata'))) {
      return RECIPE_IMAGE_MAP['sengu-vangi-batata-sambar'];
    }
    if (fullText.includes('dheim') || fullText.includes('curd') || fullText.includes('buttermilk') || fullText.includes('mor')) {
      return RECIPE_IMAGE_MAP['dheim-ounty'];
    }
    if (fullText.includes('losan') || fullText.includes('garlic') || fullText.includes('poondu')) {
      return RECIPE_IMAGE_MAP['losan-kolkar'];
    }
    if (fullText.includes('koduk')) {
      return RECIPE_IMAGE_MAP['koduk-ounty'];
    }
    if (fullText.includes('mithi') || fullText.includes('fenugreek') || fullText.includes('vendhaya')) {
      return RECIPE_IMAGE_MAP['mithi-kolkar'];
    }
    if (fullText.includes('bela') || fullText.includes('paruppu')) {
      return RECIPE_IMAGE_MAP['bela-ounty'];
    }
    return RECIPE_IMAGE_MAP['thakkali-ounty'];
  }

  return RECIPE_IMAGE_MAP['ambat-bhaath'];
}
