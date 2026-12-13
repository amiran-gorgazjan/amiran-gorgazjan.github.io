import type { Cue, Track } from './koobas-music'

const preference = 'koobas.music'

export function createMusic(terminal: HTMLElement, audio: AudioContext | undefined) {
    if (!audio || typeof Worker === 'undefined') return
    let worker: Worker
    try {
        worker = new Worker('/build/games/koobas/audio-player/koobas-music.js')
    } catch {
        return
    }

    let enabled = true
    try { enabled = localStorage.getItem(preference) !== 'off' } catch {}
    const master = audio.createGain()
    const filter = audio.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = -3
    let cutoff = 4800
    filter.frequency.value = cutoff
    filter.connect(master).connect(audio.destination)
    let current: Cue | undefined
    let playing: { source: AudioBufferSourceNode, gain: GainNode } | undefined

    const volume = () => enabled && !document.hidden ? .2 : 0
    master.gain.value = volume()
    const adjustVolume = () => master.gain.setTargetAtTime(volume(), audio.currentTime, .035)
    const onKey = (event: KeyboardEvent) => {
        if (audio.state === 'suspended') void audio.resume().catch(() => {})
        if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.key.toLowerCase() !== 'm') return
        event.preventDefault()
        event.stopPropagation()
        if (event.repeat) return
        enabled = !enabled
        adjustVolume()
        try { localStorage.setItem(preference, enabled ? 'on' : 'off') } catch {}
    }
    terminal.addEventListener('keydown', onKey, true)
    document.addEventListener('visibilitychange', adjustVolume)

    const fadeOut = (duration: number) => {
        if (!playing) return
        const { source, gain } = playing
        gain.gain.cancelScheduledValues(audio.currentTime)
        gain.gain.setTargetAtTime(0, audio.currentTime, duration / 6)
        source.stop(audio.currentTime + duration)
        playing = undefined
    }

    worker.onmessage = ({ data }: MessageEvent<Track>) => {
        if (data.cue !== current || audio.state === 'closed') return
        const buffer = audio.createBuffer(2, data.left.length, data.sampleRate)
        buffer.getChannelData(0).set(data.left)
        buffer.getChannelData(1).set(data.right)
        const source = audio.createBufferSource()
        source.buffer = buffer
        source.loop = data.loop
        const gain = audio.createGain()
        source.connect(gain).connect(filter)
        source.onended = () => {
            gain.disconnect()
            if (playing?.source === source) playing = undefined
        }
        fadeOut(.55)
        const start = audio.currentTime + (data.loop ? 0 : .38)
        gain.gain.value = 0
        gain.gain.setTargetAtTime(1, start, .045)
        source.start(start)
        playing = { source, gain }
    }

    return {
        play(cue: Cue, lantern = true, oil = 0) {
            if (cue !== current) {
                current = cue
                worker.postMessage(cue)
            }
            const target = !lantern ? 950 : oil ? 8500 : 4800
            if (target === cutoff) return
            cutoff = target
            filter.frequency.setTargetAtTime(cutoff, audio.currentTime, .18)
        },
        destroy() {
            current = undefined
            worker.terminate()
            document.removeEventListener('visibilitychange', adjustVolume)
            terminal.removeEventListener('keydown', onKey, true)
            master.gain.setTargetAtTime(0, audio.currentTime, .015)
            fadeOut(.09)
        },
    }
}
