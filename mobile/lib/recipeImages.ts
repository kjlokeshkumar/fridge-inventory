import { API_BASE_URL } from '@/lib/api';

const RECIPE_IMAGE_MAP: Record<string, string> = {
  'thakkali-ounty': '/images/recipes/thakkali_ounty_curry.jpg',
  'losan-kolkar': '/images/recipes/losan_kolkar.jpg',
  'koduk-ounty': '/images/recipes/koduk_ounty.jpg',
  'dheim-ounty': '/images/recipes/dheim-ounty.jpg',
  'mithi-kolkar': '/images/recipes/mithi-kolkar.jpg',
  'bela-ounty': '/images/recipes/bela-ounty.jpg',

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

  'beans-batata-ambat': '/images/recipes/beans-batata-ambat.jpg',
  'kachchana-ambat': '/images/recipes/kachchana_ambat.jpg',
  'mula-ambat': '/images/recipes/mula-ambat.jpg',
  'nalar-doodh-ounty': '/images/recipes/nalar-doodh-ounty.jpg',
  'pavakkai-vangi-pitla': '/images/recipes/pavakkai-vangi-pitla.jpg',
  'vangi-pitla': '/images/recipes/vangi_budith.jpg',
  'kajali-ambat': '/images/recipes/kajali-ambat.jpg',
  'meal-maker-ambat': '/images/recipes/meal-maker-ambat.jpg',
  'cauliflower-kulambu': '/images/recipes/cauliflower-kulambu.jpg',

  'joman-pilchar': '/images/recipes/joman_pilchar_rasam.jpg',
  'bhajji-keerai-charu': '/images/recipes/bhajji-keerai-charu.jpg',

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

  'sengu-vangi-batata-sambar': '/images/recipes/sengu_vangi_batata_sambar.jpg',
  'neelambela-sambar': '/images/recipes/neelambela-sambar.jpg',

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

  'polte-chaino': '/images/recipes/polte-chaino.jpg',
  'chaino-kolkar': '/images/recipes/chaino-kolkar.jpg',
  'sugi-pilchar-bhurko-chicken-varuval': '/images/recipes/sugi-pilchar-bhurko-chicken-varuval.jpg',
  'jaleela-koli-ounty': '/images/recipes/jaleela-koli-ounty.jpg',
  'meen-karuvadu-kodhi': '/images/recipes/meen-karuvadu-kodhi.jpg',
  'karuvadu-kodhi': '/images/recipes/meen-karuvadu-kodhi.jpg',
  'anda-ounty': '/images/recipes/anda-ounty.jpg',
  'anda-curry-gravy': '/images/recipes/anda-curry-gravy.jpg',
  'egg-masala-roast': '/images/recipes/egg-masala-roast.jpg',
};

function resolveRelativeImagePath(recipe?: {
  title?: string;
  name?: string;
  englishSubtitle?: string;
  category?: string;
  id?: string;
  dietaryType?: string;
  imageUrl?: string;
}): string {
  if (!recipe) return RECIPE_IMAGE_MAP['ambat-bhaath'];
  if (recipe.imageUrl && recipe.imageUrl.startsWith('/')) return recipe.imageUrl;
  if (recipe.id && RECIPE_IMAGE_MAP[recipe.id]) return RECIPE_IMAGE_MAP[recipe.id];

  const title = (recipe.title || recipe.name || '').toLowerCase();
  const sub = (recipe.englishSubtitle || '').toLowerCase();
  const category = (recipe.category || '').toLowerCase();
  const fullText = `${title} ${sub}`;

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
    if (fullText.includes('mixture')) return RECIPE_IMAGE_MAP['mixture-chutney'];
    if (fullText.includes('thakkali') || fullText.includes('tomato')) return RECIPE_IMAGE_MAP['thakkali-chutney'];
    if (fullText.includes('alla') || fullText.includes('inji') || fullText.includes('ginger')) return RECIPE_IMAGE_MAP['alla-chutni'];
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

  if (category.includes('sambar') || title.includes('sambar') || title.includes('sambhar')) {
    if (fullText.includes('nilam') || fullText.includes('neelam') || fullText.includes('paasi') || fullText.includes('moong')) {
      return RECIPE_IMAGE_MAP['neelambela-sambar'];
    }
    return RECIPE_IMAGE_MAP['sengu-vangi-batata-sambar'];
  }

  if (category.includes('pilchar') || category.includes('charu') || title.includes('rasam') || title.includes('charu') || title.includes('pilchar')) {
    if (fullText.includes('keerai') || fullText.includes('bhajji') || fullText.includes('spinach')) {
      return RECIPE_IMAGE_MAP['bhajji-keerai-charu'];
    }
    return RECIPE_IMAGE_MAP['joman-pilchar'];
  }

  if (category.includes('bhairi') || category.includes('appam') || category.includes('sweet') || category.includes('snack')) {
    if (title.includes('halwa')) return RECIPE_IMAGE_MAP['madurai-halwa'];
    if (title.includes('laddu') || title.includes('boondi')) return RECIPE_IMAGE_MAP['boondi-laddu'];
    if (title.includes('kesari')) return RECIPE_IMAGE_MAP['semiya-kesari'];
    if (title.includes('payasam') || title.includes('paes') || title.includes('kheer')) return RECIPE_IMAGE_MAP['kenni-paes'];
    if (title.includes('dhowlo') || title.includes('kozhukattai') || title.includes('kandhullo') || title.includes('modak')) {
      return RECIPE_IMAGE_MAP['thengai-pooranam-dhowlo'];
    }
    if (title.includes('appam') || title.includes('karupatti') || title.includes('loni')) return RECIPE_IMAGE_MAP['loni-karupatti-appam'];
    if (/\b(dosa|dosai|diido|uttapam|thosai|appe)\b/i.test(title) || /\badai\b/i.test(title)) {
      return RECIPE_IMAGE_MAP['dosa-diido'];
    }
    if (/\b(poori|puri)\b/i.test(title)) return RECIPE_IMAGE_MAP['poori-masala'];
    return RECIPE_IMAGE_MAP['pangarapaan-nalar-bhairi'];
  }

  if (category.includes('non-veg') || recipe.dietaryType === 'Non-Veg' || recipe.dietaryType === 'Eggitarian') {
    if (/\b(anda|eggs?|muttai)\b/i.test(fullText)) {
      if (fullText.includes('roast') || fullText.includes('masala') || fullText.includes('thokku') || fullText.includes('varuval')) {
        return RECIPE_IMAGE_MAP['egg-masala-roast'];
      }
      if (fullText.includes('gravy') || fullText.includes('curry')) return RECIPE_IMAGE_MAP['anda-curry-gravy'];
      return RECIPE_IMAGE_MAP['anda-ounty'];
    }
    if (fullText.includes('meen') || fullText.includes('fish') || fullText.includes('karuvadu') || fullText.includes('prawn') || fullText.includes('shrimp') || fullText.includes('thirukkai')) {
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

  if (category.includes('bhaath') || category.includes('pongal') || category.includes('rice')) {
    if (/\b(biryani|briyani|pulao|pulav|kuska)\b/i.test(title)) return RECIPE_IMAGE_MAP['madurai-biryani'];
    if (title.includes('mudha') || title.includes('ven pongal')) return RECIPE_IMAGE_MAP['mudha-pongal'];
    if (title.includes('serki') || title.includes('gullu') || title.includes('sweet pongal') || title.includes('sakkarai')) {
      return RECIPE_IMAGE_MAP['serki-bhaath-gullu-pongal'];
    }
    if (title.includes('thakkali') || title.includes('tomato')) return RECIPE_IMAGE_MAP['thakkali-pongal'];
    if (title.includes('limbu') || title.includes('lemon') || title.includes('thoop')) return RECIPE_IMAGE_MAP['limbu-thoop-mhuri-pongal'];
    return RECIPE_IMAGE_MAP['ambat-bhaath'];
  }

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
    if (fullText.includes('cauliflower') || fullText.includes('gobi')) return RECIPE_IMAGE_MAP['cauliflower-kulambu'];
    if (fullText.includes('meal maker') || fullText.includes('soya')) return RECIPE_IMAGE_MAP['meal-maker-ambat'];
    if (fullText.includes('kajali')) return RECIPE_IMAGE_MAP['kajali-ambat'];
    return RECIPE_IMAGE_MAP['kachchana-ambat'];
  }

  if (category.includes('ounty') || category.includes('kolkar')) {
    if ((fullText.includes('drumstick') || fullText.includes('drum stick') || fullText.includes('sevvakai') || fullText.includes('sengu')) && (fullText.includes('brinjal') || fullText.includes('vangi') || fullText.includes('batata'))) {
      return RECIPE_IMAGE_MAP['sengu-vangi-batata-sambar'];
    }
    if (fullText.includes('dheim') || fullText.includes('curd') || fullText.includes('buttermilk') || fullText.includes('mor')) {
      return RECIPE_IMAGE_MAP['dheim-ounty'];
    }
    if (fullText.includes('losan') || fullText.includes('garlic') || fullText.includes('poondu')) return RECIPE_IMAGE_MAP['losan-kolkar'];
    if (fullText.includes('koduk')) return RECIPE_IMAGE_MAP['koduk-ounty'];
    if (fullText.includes('mithi') || fullText.includes('fenugreek') || fullText.includes('vendhaya')) return RECIPE_IMAGE_MAP['mithi-kolkar'];
    if (fullText.includes('bela') || fullText.includes('paruppu')) return RECIPE_IMAGE_MAP['bela-ounty'];
    return RECIPE_IMAGE_MAP['thakkali-ounty'];
  }

  return RECIPE_IMAGE_MAP['ambat-bhaath'];
}

export function getRecipeImageUri(recipe?: {
  title?: string;
  name?: string;
  englishSubtitle?: string;
  category?: string;
  id?: string;
  dietaryType?: string;
  imageUrl?: string;
}): string {
  if (recipe?.imageUrl && /^https?:\/\//i.test(recipe.imageUrl)) {
    return recipe.imageUrl;
  }
  const rel = resolveRelativeImagePath(recipe);
  return `${API_BASE_URL}${rel}`;
}

export function getIngredientImageUri(name: string): string | null {
  if (!name) return null;
  const lower = name.toLowerCase().trim();

  if (lower.includes('onion') || lower.includes('vengayam') || lower.includes('kando')) {
    return `${API_BASE_URL}/images/ingredients/onion.jpg`;
  }
  if (lower.includes('yellow') && (lower.includes('capsicum') || lower.includes('bell pepper'))) {
    return `${API_BASE_URL}/images/ingredients/yellow_capsicum.jpg`;
  }
  if (lower.includes('capsicum') || lower.includes('bell pepper') || lower.includes('shimla')) {
    return `${API_BASE_URL}/images/ingredients/capsicum_green.jpg`;
  }
  if (lower.includes('cabbage')) return `${API_BASE_URL}/images/ingredients/red_cabbage.jpg`;
  if (lower.includes('radish') || lower.includes('mooli') || lower.includes('turnip')) {
    return `${API_BASE_URL}/images/ingredients/radish_diced.jpg`;
  }
  if (lower.includes('tomato') || lower.includes('thakkali') || lower.includes('takkali')) {
    return `${API_BASE_URL}/images/ingredients/tomato.jpg`;
  }
  if (lower.includes('potato') || lower.includes('batata') || lower.includes('aloo')) {
    return `${API_BASE_URL}/images/ingredients/potato.jpg`;
  }
  if (lower.includes('carrot')) return `${API_BASE_URL}/images/ingredients/carrot.jpg`;
  if (lower.includes('brinjal') || lower.includes('eggplant') || lower.includes('vangi')) {
    return `${API_BASE_URL}/images/ingredients/brinjal.jpg`;
  }
  if (lower.includes('drumstick') || lower.includes('sevvakai') || lower.includes('sengu') || lower.includes('moringa')) {
    return `${API_BASE_URL}/images/ingredients/drumstick.jpg`;
  }
  if (lower.includes('bean') || lower.includes('jinnavara')) {
    return `${API_BASE_URL}/images/ingredients/beans.jpg`;
  }
  if (lower.includes('coconut') || lower.includes('nalar')) {
    return `${API_BASE_URL}/images/ingredients/coconut.jpg`;
  }
  if (lower.includes('garlic') || lower.includes('losan')) {
    return `${API_BASE_URL}/images/ingredients/garlic.jpg`;
  }
  if (lower.includes('ginger') || lower.includes('alla') || lower.includes('adrak')) {
    return `${API_BASE_URL}/images/ingredients/ginger.jpg`;
  }
  if (lower.includes('green') && (lower.includes('chilli') || lower.includes('chili') || lower.includes('mirsang'))) {
    return `${API_BASE_URL}/images/ingredients/green_chilli.jpg`;
  }
  if (lower.includes('curry leave') || lower.includes('curry leaf') || lower.includes('karuveppilai') || lower.includes('kariveppilai')) {
    return `${API_BASE_URL}/images/ingredients/curry_leaves.jpg`;
  }
  if (lower.includes('coriander') || lower.includes('kothmir') || lower.includes('dhaniya') || lower.includes('cilantro') || lower.includes('mint') || lower.includes('pudina') || lower.includes('spinach') || lower.includes('keerai') || lower.includes('bhajji')) {
    return `${API_BASE_URL}/images/ingredients/coriander.jpg`;
  }
  if (lower.includes('turmeric') || lower.includes('manjal') || lower.includes('haldi')) {
    return `${API_BASE_URL}/images/ingredients/turmeric.jpg`;
  }
  if ((lower.includes('chilli') || lower.includes('chili') || lower.includes('mirsang')) && (lower.includes('powder') || lower.includes('dry') || lower.includes('red') || lower.includes('bhurko'))) {
    return `${API_BASE_URL}/images/ingredients/chilli_powder.jpg`;
  }
  if (lower.includes('sambar') || lower.includes('bhurko') || lower.includes('masala') || lower.includes('rasam powder')) {
    return `${API_BASE_URL}/images/ingredients/sambar_powder.jpg`;
  }
  if (lower.includes('pepper') || lower.includes('milagu')) {
    return `${API_BASE_URL}/images/ingredients/pepper.jpg`;
  }
  if (lower.includes('mustard') || lower.includes('kadugu') || lower.includes('cumin') || lower.includes('jeera') || lower.includes('seeragam')) {
    return `${API_BASE_URL}/images/ingredients/mustard_cumin.jpg`;
  }
  if (lower.includes('fenugreek') || lower.includes('methi') || lower.includes('vendhayam') || lower.includes('mithi')) {
    return `${API_BASE_URL}/images/ingredients/fenugreek.jpg`;
  }
  if (lower.includes('tamarind') || lower.includes('puli')) {
    return `${API_BASE_URL}/images/ingredients/tamarind.jpg`;
  }
  if (lower.includes('chana dal') || lower.includes('harbara') || lower.includes('roasted gram') || lower.includes('chenna') || lower.includes('besan')) {
    return `${API_BASE_URL}/images/ingredients/chana_dal.jpg`;
  }
  if (lower.includes('toor') || lower.includes('tuvaram') || lower.includes('thoor')) {
    return `${API_BASE_URL}/images/ingredients/toor_dal.jpg`;
  }
  if (lower.includes('urad') || lower.includes('udith') || lower.includes('udidu')) {
    return `${API_BASE_URL}/images/ingredients/urad_dal.jpg`;
  }
  if (lower.includes('moong') || lower.includes('pasi bela')) {
    return `${API_BASE_URL}/images/ingredients/moong_dal.jpg`;
  }
  if (lower.includes('chickpea') || lower.includes('kachchana') || lower.includes('chana')) {
    return `${API_BASE_URL}/images/ingredients/chickpeas.jpg`;
  }
  if (lower.includes('poha') || lower.includes('aval')) {
    return `${API_BASE_URL}/images/ingredients/poha.jpg`;
  }
  if (lower.includes('rice') || lower.includes('pacharisi') || lower.includes('bhaath') || lower.includes('pongal')) {
    return `${API_BASE_URL}/images/ingredients/rice.jpg`;
  }
  if (lower.includes('cardamom') || lower.includes('elakkai') || lower.includes('yelakkai') || lower.includes('elaichi')) {
    return `${API_BASE_URL}/images/ingredients/cardamom.jpg`;
  }
  if (lower.includes('jaggery') || lower.includes('gullu') || lower.includes('sugar')) {
    return `${API_BASE_URL}/images/ingredients/jaggery.jpg`;
  }
  if (lower.includes('sesame') || lower.includes('gingelly') || lower.includes('nallennai') || /\boils?\b/i.test(lower)) {
    return `${API_BASE_URL}/images/ingredients/sesame_oil.jpg`;
  }
  if (lower.includes('ghee') || lower.includes('thoop')) {
    return `${API_BASE_URL}/images/ingredients/ghee.jpg`;
  }
  if (lower.includes('lemon') || lower.includes('limbu') || lower.includes('lime')) {
    return `${API_BASE_URL}/images/ingredients/lemon.jpg`;
  }
  if (lower.includes('curd') || lower.includes('yogurt') || lower.includes('dheim') || lower.includes('buttermilk')) {
    return `${API_BASE_URL}/images/ingredients/curd.jpg`;
  }
  if (lower.includes('salt') || lower.includes('uppu')) {
    return `${API_BASE_URL}/images/ingredients/salt.jpg`;
  }
  if (lower.includes('egg') || lower.includes('anda')) {
    return `${API_BASE_URL}/images/ingredients/egg.jpg`;
  }
  if (lower.includes('chicken') || lower.includes('koli') || lower.includes('kudi')) {
    return `${API_BASE_URL}/images/ingredients/chicken.jpg`;
  }
  if (lower.includes('mutton') || lower.includes('chaino') || lower.includes('mansa')) {
    return `${API_BASE_URL}/images/ingredients/mutton.jpg`;
  }
  if (lower.includes('fish') || lower.includes('meen') || lower.includes('karuvadu')) {
    return `${API_BASE_URL}/images/ingredients/fish.jpg`;
  }
  if (lower.includes('cashew') || lower.includes('kaju') || lower.includes('mundhiri')) {
    return `${API_BASE_URL}/images/ingredients/cashews.jpg`;
  }
  if (lower.includes('raisin') || lower.includes('kismis')) {
    return `${API_BASE_URL}/images/ingredients/raisins.jpg`;
  }
  if (lower.includes('cinnamon') || lower.includes('clove') || lower.includes('lavangam')) {
    return `${API_BASE_URL}/images/ingredients/cinnamon_cloves.jpg`;
  }
  if (lower.includes('asafoetida') || lower.includes('hing') || lower.includes('kaya')) {
    return `${API_BASE_URL}/images/ingredients/asafoetida.jpg`;
  }
  if (lower.includes('poppy') || lower.includes('kas kas') || lower.includes('kaskas')) {
    return `${API_BASE_URL}/images/ingredients/poppy_seeds.jpg`;
  }
  if (lower.includes('bitter gourd') || lower.includes('pavakkai') || lower.includes('karela')) {
    return `${API_BASE_URL}/images/ingredients/bitter_gourd.jpg`;
  }
  if (lower.includes('peanut') || lower.includes('groundnut')) {
    return `${API_BASE_URL}/images/ingredients/peanuts.jpg`;
  }
  if (lower.includes('amla') || lower.includes('gooseberry') || lower.includes('nellika')) {
    return `${API_BASE_URL}/images/ingredients/gooseberry.jpg`;
  }

  return null;
}
