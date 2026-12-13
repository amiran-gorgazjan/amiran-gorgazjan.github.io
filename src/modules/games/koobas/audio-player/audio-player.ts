const files = {
    'punch1': 'punch1.wav',
    'apple-bite-1': 'apple-bite-1.mp3',
    'player-death': 'player-death.wav',
    'step': 'step.wav',
    'ascend': 'ascend.wav',
}
type SoundName = keyof typeof files

const buffers = new Map<string, AudioBuffer>()
let context: AudioContext | undefined

export function loadAllSounds() {
    if (context) return context
    if (typeof AudioContext === 'undefined') return
    try {
        context = new AudioContext()
    } catch {
        return
    }
    const audio = context
    // Each sound is optional. Start play immediately, even when a file is missing.
    void Promise.allSettled(Object.entries(files).map(async ([name, file]) => {
        const response = await fetch(`/modules/games/koobas/audio-player/files/${file}`)
        if (response.ok) buffers.set(name, await audio.decodeAudioData(await response.arrayBuffer()))
    }))
    return audio
}

export function playAudio(name: SoundName) {
    const buffer = buffers.get(name)
    if (!context || !buffer || context.state === 'closed') return
    if (context.state === 'suspended') void context.resume().catch(() => {})
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    source.start()
}
