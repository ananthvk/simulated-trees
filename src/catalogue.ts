import { Color, SRGBColorSpace } from 'three'
import { architectures, growthOf, presets, random } from './plants'
import type { Architecture, Growth, Plant } from './plants'

export const treeForms: Architecture[] = ['Tree', 'Conifer', 'Palm']
export const category = (plant: Plant) => {
  const form = growthOf(plant).architecture
  if (treeForms.includes(form)) return 'Trees'
  if (form === 'Fungus') return 'Fungi'
  if (form === 'Vine' || form === 'Creeper') return 'Vines'
  return 'Plants'
}
type Entry = [name: string, latin: string, architecture: Architecture, height: number, spread: number, branches: number, stem: number, leaf: string, bark: string, growth?: Partial<Growth>]

const entries: Entry[] = [
  ['Paper Birch', 'Betula papyrifera', 'Tree', 15, 7, 15, .63, '#8baf59', '#d9d6c1', { taper: .67, leafSize: .36 }],
  ['Japanese Maple', 'Acer palmatum', 'Tree', 6, 7, 11, .44, '#9b493a', '#665044', { taper: .23, leafSize: .32 }],
  ['Blue Spruce', 'Picea pungens', 'Conifer', 17, 6, 19, .62, '#648a84', '#65524a', { taper: .90, tiers: 6, leafSize: .38, leafWidth: .18 }],
  ['Weeping Willow', 'Salix babylonica', 'Tree', 14, 13, 16, .83, '#739f4c', '#654b32', { curl: 1.3, tiers: 8, leafSize: .55, leafWidth: .24 }],
  ['Coconut Palm', 'Cocos nucifera', 'Palm', 12, 7.5, 12, .48, '#688145', '#797565', { lean: .35, tiers: 9, leafSize: 1.46, leafWidth: .32, fruit: 18, fruitSize: .23 }],
  ['Joshua Tree', 'Yucca brevifolia', 'Tree', 5, 4, 7, .43, '#78844b', '#927660', { tiers: 2, leafSize: .33, leafWidth: .28, curl: .75 }],
  ['Crabapple', 'Malus floribunda', 'Tree', 5.5, 5.8, 11, .52, '#6e8a42', '#654435', { flowers: 75, bloom: '#ed9cae', bloomSize: .23, fruit: 19, fruitSize: .12 }],
  ['African Baobab', 'Adansonia digitata', 'Tree', 17, 12, 9, 2.85, '#779450', '#8a7964', { tiers: 3, taper: .37, leafSize: .60 }],
  ['Coastal Cypress', 'Cupressus macrocarpa', 'Conifer', 14, 9, 12, .81, '#678160', '#735541', { lean: .62, curl: .84, taper: .25, tiers: 6, leafSize: .42, leafWidth: .48 }],
  ['Redwood', 'Sequoia sempervirens', 'Conifer', 31, 9, 21, 1.65, '#5d7750', '#9b5840', { taper: .88, tiers: 7, leafSize: .44, leafWidth: .23 }],
  ['Hydrangea', 'Hydrangea macrophylla', 'Shrub', 1.6, 1.8, 16, .043, '#61864e', '#658053', { flowers: 75, petals: 5, bloom: '#8d94cf', bloomSize: .13 }],
  ['Lady Fern', 'Athyrium filix-femina', 'Fern', 1.0, 1.45, 11, .036, '#8aac55', '#71814b', { tiers: 10, leafSize: .23, leafWidth: .38, curl: .52 }],
  ['Silver Grass', 'Miscanthus sinensis', 'Grass', 1.55, 1.0, 23, .018, '#8d9b67', '#909276', { tiers: 7, leafSize: .34, leafWidth: .12, flowers: 24, bloom: '#d5c6a9', bloomSize: .06, petals: 4 }],
  ['Sunflower', 'Helianthus annuus', 'Herb', 1.9, .67, 4, .032, '#648742', '#657844', { flowers: 27, petals: 15, bloom: '#f2bb35', bloomSize: .18, leafSize: .23 }],
  ['Blue Columbine', 'Aquilegia coerulea', 'Herb', .64, .47, 7, .018, '#6b935d', '#5e8351', { flowers: 30, petals: 5, bloom: '#9e9bdb', bloomSize: .095, leafSize: .13 }],
  ['Scarlet Poppy', 'Papaver rhoeas', 'Herb', .69, .46, 8, .013, '#6f8846', '#637e44', { flowers: 27, petals: 5, bloom: '#d45342', bloomSize: .095, leafSize: .12 }],
  ['English Ivy', 'Hedera helix', 'Vine', 2.8, 1.25, 9, .027, '#597b4d', '#786047', { curl: 1.10, leafSize: .19, leafWidth: 1.08, tiers: 10 }],
  ['Wisteria', 'Wisteria sinensis', 'Vine', 3.75, 2.4, 9, .058, '#729951', '#765846', { curl: .80, flowers: 52, bloom: '#a582c0', bloomSize: .086, tiers: 9 }],
  ['Creeping Thyme', 'Thymus serpyllum', 'Creeper', .13, .78, 19, .008, '#65804d', '#7d7764', { curl: .88, flowers: 26, bloom: '#ad739e', bloomSize: .019, leafSize: .032, tiers: 9 }],
  ['Virginia Creeper', 'Parthenocissus quinquefolia', 'Creeper', .32, 2.7, 13, .023, '#996644', '#68503e', { curl: 1.2, leafSize: .22, leafWidth: .96, fruit: 20, fruitSize: .025, fruitColor: '#656685', tiers: 9 }],
  ['Blue Agave', 'Agave tequilana', 'Succulent', 1.21, 1.55, 15, .063, '#739f99', '#71856d', { leafSize: .30, leafWidth: .63, taper: .85, tiers: 5 }],
  ['Aloe', 'Aloe vera', 'Succulent', .57, .73, 12, .034, '#72944d', '#778254', { leafSize: .21, leafWidth: .59, tiers: 4, curl: .20 }],
  ['Prickly Pear', 'Opuntia ficus-indica', 'Succulent', 1.45, 1.54, 8, .095, '#819457', '#758453', { leafSize: .32, leafWidth: 1.36, tiers: 5, curl: .23, flowers: 31, petals: 11, bloom: '#eab14a', bloomSize: .13, fruit: 21, fruitColor: '#a75770', fruitSize: .09 }],
  ['Fly Agaric', 'Amanita muscaria', 'Fungus', .29, .47, 5, .029, '#bc3c2e', '#e3d6b8', { leafSize: .077, taper: .54, flowers: 35, bloom: '#efe5ce', bloomSize: .009, roots: 0 }],
  ['Ink Cap', 'Coprinus comatus', 'Fungus', .32, .32, 6, .018, '#cfbea0', '#e5d8be', { leafSize: .041, taper: .99, roots: 0 }],
  ['Chanterelle', 'Cantharellus cibarius', 'Fungus', .15, .30, 8, .018, '#dc9c47', '#e8ae5b', { leafSize: .053, taper: .04, roots: 0 }],
]

const legacy = presets.map((p, i) => {
  const scale = [2, 2, 1.30, .54, .65, .43][i]
  return { ...p, height: p.height * scale, spread: p.spread * scale, trunk: p.trunk * scale }
})

function makePlant(entry: Entry, index: number): Plant {
  const [name, , architecture, height, spread, branches, trunk, leaf, bark, overrides] = entry
  const plant: Plant = { form: 'wild', name, seed: 2017 + index * 9281, height, spread, branches, trunk, leaf, bark, density: 73 }
  plant.growth = { ...growthOf(plant), architecture, leafSize: height * .034, roots: treeForms.includes(architecture) ? 6 : 0, ...overrides }
  return plant
}

export const catalogue = [...legacy, ...entries.map(makePlant)]
export const botanicalNames = new Map(entries.map(([name, latin]) => [name, latin]))

export function wildPlant(seed: number, type: 'tree' | 'plant'): Plant {
  const rng = random(seed)
  const forms = type === 'tree' ? treeForms : architectures.filter(form => !treeForms.includes(form))
  const architecture = forms[Math.floor(rng() * forms.length)]
  const tree = type === 'tree'
  const fungus = architecture === 'Fungus'
  const min = tree ? 3.3 : fungus ? .12 : .26
  const max = tree ? 25 : fungus ? .54 : architecture === 'Vine' ? 4.5 : architecture === 'Creeper' ? .8 : 2.2
  const range = (a: number, b: number) => a + rng() * (b - a)
  const height = range(min, max)
  const spread = height * (tree ? range(.26, 1.08) : range(.38, 1.37))
  const color = (h: number, s: number, l: number) => '#' + new Color().setHSL(h, s, l, SRGBColorSpace).getHexString()
  const plant: Plant = {
    form: 'wild', name: 'Wild ' + architecture, seed, height, spread,
    branches: Math.round(range(tree ? 6 : 3, tree ? 19 : 23)), density: Math.round(range(20, 97)),
    trunk: height * range(.018, .076),
    leaf: color(fungus || rng() < .20 ? rng() : range(.15, .33), range(.24, .70), range(.26, .66)),
    bark: color(range(.035, .15), range(.15, .48), range(.26, .56)),
  }
  plant.growth = {
    architecture, tiers: Math.round(range(2, 8)), roots: tree ? Math.round(range(2, 9)) : 0,
    lean: range(.02, .57), taper: range(.18, .92), curl: range(.14, 1.13),
    leafSize: (fungus ? spread * .17 : height * range(.022, .095)),
    leafWidth: range(.19, 1.27), flowers: rng() < .43 ? Math.round(range(9, 75)) : 0,
    bloom: color(rng(), range(.32, .81), range(.45, .80)), petals: Math.round(range(4, 13)),
    bloomSize: height * range(.010, .044), fruit: rng() < .23 ? Math.round(range(5, 34)) : 0,
    fruitSize: height * range(.008, .027), fruitColor: color(rng(), range(.45, .78), range(.4, .67)),
  }
  return plant
}
