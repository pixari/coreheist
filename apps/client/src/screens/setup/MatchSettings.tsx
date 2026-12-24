import { isGenerated } from '@coreheist/rules';
import { Button, Icon, IconButton, Panel, Segmented } from '../../ui/index.ts';
import type { Choices } from '../../match/choices.ts';
import { MAPS, mapName } from '../../match/choices.ts';
import { Frame, Label } from '../frame/Frame.tsx';
import type { SoundSettings } from '../../platform/audio.ts';
import { SoundToggles } from '../sound/SoundToggles.tsx';
import s from './MatchSettings.module.css';

export interface MatchSettingsProps {
  readonly choices: Choices;
  /** Whether a generated map can be drawn (the vetted pool is not empty). */
  readonly canGenerate: boolean;
  readonly onMap: (map: string) => void;
  /** Draws another generated map. */
  readonly onNewMap: () => void;
  readonly onNight: (night: boolean) => void;
  readonly sound: SoundSettings;
  readonly onSound: (s: SoundSettings) => void;
  /** The call sign online opponents see, and a way to draw another. */
  readonly callsign: string;
  readonly onNewCallsign: () => void;
  readonly onDone: () => void;
}

const MAP_TEXT: Readonly<Record<(typeof MAPS)[number], string>> = {
  alpha: 'The first map: an open centre, terminals on the flanks.',
  bravo: 'Walls in the centre: more cover, more ways around.',
};

/** Where and when the match is played: the map, and day or night. */
export function MatchSettings({ choices, canGenerate, onMap, onNewMap, onNight, sound, onSound, callsign, onNewCallsign, onDone }: MatchSettingsProps) {
  const generated = isGenerated(choices.map);
  return (
    <Frame id="settings-screen" title="Match" onBack={onDone} footer={<Button variant="secondary" icon="confirm" onClick={onDone}>Done</Button>}>
      <Label>Map</Label>
      <div class={s.maps} role="radiogroup" aria-label="Map">
        {MAPS.map((m) => (
          <MapOption key={m} title={mapName(m)} text={MAP_TEXT[m]} on={choices.map === m} onPick={() => onMap(m)} />
        ))}
        {canGenerate && (
          <div class={s.generated}>
            <MapOption
              title={generated ? mapName(choices.map) : 'Generated'}
              text="A new layout, picked from maps the bots found fair."
              on={generated}
              onPick={onNewMap}
            />
            {generated && <IconButton icon="random" label="Another generated map" onClick={onNewMap} />}
          </div>
        )}
      </div>

      <Label>Light</Label>
      <Segmented
        label="Day or night"
        value={choices.night ? 'night' : 'day'}
        onChange={(v) => onNight(v === 'night')}
        options={[
          { value: 'day', label: 'Day' },
          { value: 'night', label: 'Night' },
        ]}
      />
      <p class={s.note}>
        <Icon name={choices.night ? 'night' : 'day'} size={16} />
        {choices.night
          ? 'Every unit sees 1 tile less. A unit that attacks gives itself away until its next turn.'
          : 'Normal sight.'}
      </p>

      <Label>Sound</Label>
      <SoundToggles value={sound} onChange={onSound} />

      <Label>Call sign online</Label>
      <div class={s.generated}>
        <Panel fillClass={s.map}>
          <Icon name="friend" size={22} />
          <span class={s.text}>
            <span class={s.title} id="callsign">{callsign}</span>
            <span class={s.sub}>What your opponent sees. Drawn from a list, so nobody can type a rude one.</span>
          </span>
        </Panel>
        <IconButton icon="random" label="Draw another call sign" onClick={onNewCallsign} />
      </div>
    </Frame>
  );
}

interface MapOptionProps {
  readonly title: string;
  readonly text: string;
  readonly on: boolean;
  readonly onPick: () => void;
}

function MapOption({ title, text, on, onPick }: MapOptionProps) {
  return (
    <button type="button" role="radio" aria-checked={on} class={s.option} onClick={onPick}>
      <Panel tone={on ? 'own' : 'neutral'} glow={on} fillClass={s.map}>
        <Icon name="map" size={20} />
        <span class={s.text}>
          <span class={s.title}>{title}</span>
          <span class={s.sub}>{text}</span>
        </span>
      </Panel>
    </button>
  );
}
