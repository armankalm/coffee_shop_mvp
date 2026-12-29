const photos: Record<string, string> = {
  'цельное молоко': 'whole',
  'обезжиренное молоко': 'skim',
  'соевое молоко': 'soy',
  'овсяное молоко': 'oat',
  'кокосовое молоко': 'coconut',
  'миндальное молоко': 'almond',
  'безлактозное молоко': 'lactose',
  'ванильный сироп': 'vanilla',
  'карамельный сироп': 'caramel',
  'лесной орех': 'hazelnut',
  'кокосовый сироп': 'coconut-syrup',
  'шоколадный сироп': 'chocolate',
  'лавандовый сироп': 'lavender',
  'сироп маракуйи': 'passion',
  'имбирный сироп': 'ginger',
  'взбитые сливки': 'cream',
  'шоколадная крошка': 'shavings',
  'корица': 'cinnamon',
  'какао-порошок': 'cocoa',
  'маршмелоу': 'marshmallow',
  'карамельная крошка': 'toffee',
  'цедра апельсина': 'orange',
  'мята': 'mint',
  'дополнительный эспрессо': 'shot',
  'без кофеина': 'decaf',
  'холодный лед': 'ice',
  'двойная порция': 'double',
  'сахар тростниковый': 'sugar',
  'подогрев стакана': 'warm',
  'без сахара': 'unsweetened',
  'лимон': 'lemon',
  'мед': 'honey'
}

export function ingredientPhoto(name: string) {
  const key = name.toLowerCase().trim().replaceAll('ё', 'е')
  return Object.hasOwn(photos, key) ? '/ingredients/' + photos[key] + '.webp' : null
}
