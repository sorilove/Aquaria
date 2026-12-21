import { isPlant, kinds, landscapes, type Kind, type Prop, type Setup, type Tank } from '../world/catalog.ts'

// The loader and the editor share a manifest. Finish decoding a new
// selection before taking the previous, still usable scene off the screen.
export class Resources {
  images = new Set<string>()
  models = new Set<string>()

  private surface(name: string) {
    this.images.add(name + '_diff').add(name + '_nor_gl')
  }
  floor(name: string) {
    this.surface(name)
    this.images.add(name + '_relief')
  }
  backdrop(id: string) {
    if (landscapes.some((name) => name === id)) this.images.add(id)
  }
  animal(id: Kind) {
    // These three creatures use procedural skin. Their atlas entries
    // are only needed for the thumbnails in the selection menu.
    if (id !== 'krill' && id !== 'shrimp' && id !== 'jelly') this.images.add(kinds[id].page)
  }
  prop(id: Prop) {
    if (isPlant(id)) {
      this.images.add('leaves').add('fronds')
      return
    }
    switch (id) {
      case 'stone':
      case 'pile':
        this.models.add('moss')
        break
      case 'peak':
      case 'cliff':
        this.models.add('slab').add('lichen')
        break
      case 'wood':
        this.models.add('log').add('twigs')
        break
      case 'antler':
      case 'brain':
        this.models.add('moss').add(id === 'brain' ? 'brain' : 'staghorn')
        break
      case 'pot':
        this.models.add('pot')
        break
      case 'bio':
      case 'air':
        this.surface('lava')
        break
      case 'arch':
      case 'column':
      case 'bridge':
        if (id !== 'bridge') this.models.add('slab')
        this.surface('lichen')
        this.surface('limestone')
        break
      case 'chest':
      case 'anchor':
      case 'toro':
      case 'gate':
        this.surface('oxide')
        if (id === 'gate' || id === 'toro') this.surface('lichen')
        if (id === 'gate' || id === 'chest') this.surface('bark')
        break
    }
  }
}

export function roomResources(tank: Tank, room: Setup) {
  const files = new Resources()
  // Shared cabinet, surface film and fine substrate layers.
  for (const name of [
    'walnut',
    'plaster',
    'lichen_diff',
    'sand_diff',
    'gravel_diff',
    'coral_diff',
    'coral_nor_gl',
    'river',
  ])
    files.images.add(name)
  if (!['reef', 'ruin', 'moon'].includes(tank) && room.settings.floor !== 'coral')
    files.images.add('bark_diff').add('bark_nor_gl')
  files.floor(room.settings.floor)
  files.backdrop(room.settings.background)
  for (const id of Object.keys(room.counts) as Kind[]) if (room.counts[id]) files.animal(id)
  for (const { id } of room.items) files.prop(id)
  return files
}
