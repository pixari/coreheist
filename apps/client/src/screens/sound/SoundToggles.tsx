import { Chip } from '../../ui/index.ts';
import type { SoundSettings } from '../../platform/audio.ts';
import s from './SoundToggles.module.css';

/** Sound effects and the soundtrack, each on or off: in the match settings and the match menu. */
export function SoundToggles({ value, onChange }: { readonly value: SoundSettings; readonly onChange: (s: SoundSettings) => void }) {
  return (
    <div class={s.row} role="group" aria-label="Sound">
      <Chip icon={value.effects ? 'sound' : 'soundOff'} on={value.effects} onClick={() => onChange({ ...value, effects: !value.effects })}>
        Effects {value.effects ? 'on' : 'off'}
      </Chip>
      <Chip icon="music" on={value.music} onClick={() => onChange({ ...value, music: !value.music })}>
        Music {value.music ? 'on' : 'off'}
      </Chip>
    </div>
  );
}
