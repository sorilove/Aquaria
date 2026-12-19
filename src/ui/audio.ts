import type { Aquarium } from '../app.ts'
import { mediaUrl } from '../media.ts'
import { clamp } from '../world/catalog.ts'
import type { Life, WaterEvent } from '../world/life.ts'
import { hear, listener, mixRoom } from './soundscape.ts'

const scale = (level: number) => (level / 100) ** 1.45
const choose = (clips: AudioBuffer[]) => clips[Math.floor(Math.random() * clips.length)]
// An aquarium can run for hours at the same camera angle. Let a ramp finish
// instead of scheduling identical automation events on every animation tick.
const targets = new WeakMap<AudioParam, number>()
function ease(param: AudioParam, value: number, now: number, time = 0.095) {
  if (targets.get(param) === value) return
  targets.set(param, value)
  param.setTargetAtTime(value, now, time)
}

async function createMix(ctx: AudioContext) {
  // No audio requests or decoding until the user turns the speaker on.
  const read = async (file: string) => {
    const response = await fetch(mediaUrl('sound/' + file))
    if (!response.ok) throw new Error('Cannot load ' + file)
    return ctx.decodeAudioData(await response.arrayBuffer())
  }
  const [current, cascade, air, depth, motor, drops, splash, feed] = await Promise.all(
    [
      'current.mp3',
      'return.mp3',
      'aerator.mp3',
      'submerged.mp3',
      'motor.mp3',
      'drops.wav',
      'splash.wav',
      'feed.wav',
    ].map(read),
  )
  // Isolate each faded recording before transposing it. A fast drop must
  // never run into the following one, even at a different device sample rate.
  function split(buffer: AudioBuffer, count: number) {
    const data = buffer.getChannelData(0)
    const length = Math.floor(data.length / count)
    return Array.from({ length: count }, (_, i) => {
      const clip = ctx.createBuffer(1, length, buffer.sampleRate)
      clip.copyToChannel(data.subarray(length * i, length * (i + 1)), 0)
      return clip
    })
  }
  const master = ctx.createGain()
  master.gain.value = 0
  // Preserve quiet details. Round off only loud, overlapping splashes.
  const limiter = ctx.createWaveShaper()
  limiter.curve = Float32Array.from({ length: 2049 }, (_, i) => {
    const x = (i - 1024) / 1024
    return Math.abs(x) < 0.6 ? x : Math.sign(x) * (0.6 + 0.38 * Math.tanh((Math.abs(x) - 0.6) / 0.38))
  })
  master.connect(limiter).connect(ctx.destination)
  function bus() {
    const input = ctx.createBiquadFilter()
    input.type = 'lowpass'
    input.Q.value = -3
    input.frequency.value = 10000
    const level = ctx.createGain()
    input.connect(level).connect(master)
    return { input, level: level.gain }
  }
  const water = bus(),
    bubbles = bus(),
    equipment = bus()
  function loop(buffer: AudioBuffer, output: AudioNode, period: number, pan = 0, rate = 1) {
    const player = ctx.createBufferSource()
    player.buffer = buffer
    player.loop = true
    // Quarter-second wrapped handles keep MP3 encoder padding outside the loop.
    player.loopStart = 0.25
    player.loopEnd = 0.25 + period
    player.playbackRate.value = rate
    const level = ctx.createGain(),
      stereo = ctx.createStereoPanner()
    level.gain.value = 0
    stereo.pan.value = pan
    player.connect(level).connect(stereo).connect(output)
    player.start(0, player.loopStart + Math.random() * period)
    return { level: level.gain, pan: stereo.pan, rate: player.playbackRate }
  }
  return {
    master: master.gain,
    water,
    bubbles,
    equipment,
    drops: split(drops, 12),
    feed: split(feed, 7),
    splash,
    current: loop(current, water.input, 23.42),
    cascade: loop(cascade, water.input, 19.57),
    left: loop(air, bubbles.input, 6.37, -0.78, 0.96),
    right: loop(air, bubbles.input, 6.37, 0.78, 1.09),
    motor: loop(motor, equipment.input, 5.12),
    depth: loop(depth, water.input, 24.83),
  }
}

export class AquariumAudio {
  private app: Aquarium
  private ctx?: AudioContext
  private loading?: Promise<void>
  private mix?: Awaited<ReturnType<typeof createMix>>
  private life?: Life
  private audible = false
  private pageAway = false
  private suspendTimer = 0
  private nextMix = 0
  private nextBubble = 0
  private voices = new Set<AudioBufferSourceNode>()
  enabled = false

  constructor(app: Aquarium) {
    this.app = app
    document.addEventListener('visibilitychange', () => this.update(true))
    window.addEventListener('pagehide', () => {
      this.pageAway = true
      this.update(true)
    })
    window.addEventListener('pageshow', () => {
      this.pageAway = false
      this.update(true)
    })
  }

  async setEnabled(enabled: boolean) {
    this.enabled = enabled
    if (!enabled) return this.update(true)
    try {
      const ctx = (this.ctx ??= new AudioContext())
      // Resume in the click handler, before waiting on any network or decoding.
      const ready = ctx.resume()
      this.loading ??= createMix(ctx).then((mix) => {
        this.mix = mix
      })
      await Promise.all([ready, this.loading])
      this.update(true)
    } catch (error) {
      this.enabled = false
      this.loading = undefined
      this.mix = undefined
      void this.ctx?.close()
      this.ctx = undefined
      throw error
    }
  }

  update(force = false) {
    const ctx = this.ctx,
      mix = this.mix
    if (!ctx || !mix) return
    const app = this.app
    const playing = this.enabled && !app.paused && !this.pageAway && !document.hidden
    const now = ctx.currentTime
    const source = this.enabled ? app.life : undefined
    if (playing !== this.audible || this.life !== source) {
      if (this.life) this.life.onWater = undefined
      this.life = source
      if (source) source.onWater = this.waterEvent
      this.audible = playing
      force = true
    }
    if (!playing) {
      if (force) {
        ease(mix.master, 0, now, 0.022)
        for (const voice of this.voices) voice.stop(now + 0.15)
        clearTimeout(this.suspendTimer)
        this.suspendTimer = window.setTimeout(() => {
          if (!this.audible) void ctx.suspend()
        }, 250)
      }
      return
    }
    if (!force && now < this.nextMix) return
    if (force) {
      clearTimeout(this.suspendTimer)
      if (ctx.state !== 'running') void ctx.resume()
    }
    this.nextMix = now + 1 / 20
    const { volume, water, bubbles, equipment } = app.save.sound
    const room = mixRoom(listener(app.camera, app.rig.mode), app.life.current.jets, app.settings)
    ease(mix.master, scale(volume) * 1.53, now, 0.042)
    ease(mix.water.level, scale(water), now, 0.032)
    ease(mix.bubbles.level, scale(bubbles), now, 0.032)
    ease(mix.equipment.level, scale(equipment), now, 0.032)
    ease(mix.water.input.frequency, room.waterCutoff, now)
    ease(mix.bubbles.input.frequency, room.bubbleCutoff, now)
    for (const name of ['current', 'cascade', 'left', 'right', 'depth', 'motor'] as const)
      ease(mix[name].level, room[name], now)
    ease(mix.current.rate, 0.89 + app.settings.current * 0.0012 + app.settings.waves * 0.00075, now, 0.37)
    ease(mix.cascade.pan, room.cascadePan, now)
    ease(mix.motor.pan, room.motorPan, now)
  }

  private waterEvent = (kind: WaterEvent, x: number, y: number, z: number, strength: number) => {
    const ctx = this.ctx,
      mix = this.mix,
      app = this.app
    if (!this.enabled || !mix || !ctx || app.paused || document.hidden || this.pageAway) return
    const now = ctx.currentTime
    const ear = listener(app.camera, app.rig.mode)
    if (kind === 'touch' || kind === 'feed') {
      if (!app.save.sound.water) return
      const { pan, gain } = hear(ear, x, y, z)
      if (kind === 'touch') {
        this.play(mix.splash, mix.water.input, pan, gain * 0.88, 0.96 + Math.random() * 0.28, now)
        this.play(
          choose(mix.drops),
          mix.water.input,
          pan,
          gain * 0.36,
          0.95 + Math.random() * 0.22,
          now + 0.052,
        )
      } else {
        // Each ripple is a separate pinch of flakes, spread over the water.
        const at = now + (strength > 0.8 ? 0 : 0.035 + Math.random() * 0.26)
        if (strength > 0.8) this.play(mix.splash, mix.water.input, pan, gain * 0.43, 1.81, at)
        this.play(
          choose(mix.feed),
          mix.water.input,
          pan,
          gain * (0.22 + strength * 0.4),
          1.32 + Math.random() * 0.67,
          at,
        )
      }
      return
    }
    // At high aeration rates the continuous bed covers the fine fizz. Give
    // the larger, visible bubbles priority and leave voice slots for touch.
    const amount = app.settings.bubbles / 100
    if (!amount || !app.save.sound.bubbles || this.voices.size >= 14 || this.nextBubble > now + 0.032) return
    const size = clamp((strength - 0.014) / 0.069)
    const near = (kind === 'release') === ear.wet
    if (Math.random() > (0.09 + size * 0.71) * (near ? 1 : 0.23)) return
    const { pan, gain } = hear(ear, x, y, z)
    const amplitude = (near ? 0.16 : 0.063) * (0.25 + size * 0.75) * gain * Math.sqrt(amount)
    const pitch = (kind === 'pop' ? 1.09 : 0.82) * (1.78 - size * 0.96) * (0.87 + Math.random() * 0.28)
    const at = Math.max(now, this.nextBubble)
    this.nextBubble = at + 0.012 + Math.random() * 0.013
    this.play(choose(mix.drops), mix.bubbles.input, pan, amplitude, pitch, at)
  }

  private play(
    buffer: AudioBuffer,
    output: AudioNode,
    pan: number,
    level: number,
    rate: number,
    when: number,
  ) {
    if (this.voices.size >= 24) return
    const ctx = this.ctx!
    const player = ctx.createBufferSource(),
      volume = ctx.createGain(),
      stereo = ctx.createStereoPanner()
    player.buffer = buffer
    player.playbackRate.value = rate
    volume.gain.value = level
    stereo.pan.value = pan
    player.connect(volume).connect(stereo).connect(output)
    this.voices.add(player)
    player.onended = () => {
      this.voices.delete(player)
      player.disconnect()
      volume.disconnect()
      stereo.disconnect()
    }
    player.start(when)
  }
}
