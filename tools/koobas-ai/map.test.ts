import { expect, test } from 'bun:test'
import { describeMap } from './map'

test('remembered floor can lead off the left of the view', () => {
    expect(describeMap(['', '   ══╗', '  ,☺.║', '   ══╝', ''])).toBe([
        '??????',
        '??══╗?',
        '?,☺.║?',
        '??══╝?',
        '??????',
        'Floor reaches unknown terrain at the edge of this view: west (left)',
    ].join('\n'))
})

test('preserves unknown gaps and only labels sides with floor', () => {
    expect(describeMap([' ╔.╗', ' ║☺.', '', ' ╚,╝'])).toContain(
        '?????\n?╚,╝?\n?????\nFloor reaches unknown terrain at the edge of this view: north (up), east (right), south (down)')
    expect(describeMap(['╔══╗', '║.☺║', '╚══╝'])).not.toContain('Floor reaches')
})
