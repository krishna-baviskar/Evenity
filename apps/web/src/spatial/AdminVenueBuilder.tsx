import { useState } from 'react';
import type { BookingMode } from '@evenity/contracts';
import { Input, Select } from '../ui/forms.tsx';
import type { BlockEdits, VenueEdits } from '../admin/venue-draft.ts';
import type { SeatingClassId, VenueConfig, VenueType } from './venue-engine.ts';

const venueTypes: Partial<Record<VenueType, string>> = {
  cinema: 'Cinema',
  theatre: 'Theatre',
  concert: 'Concert arena',
  conference: 'Conference auditorium',
};

export function AdminVenueBuilder({
  config,
  mode,
  linkedBanks,
  edits,
  change,
}: {
  config: VenueConfig;
  mode: BookingMode;
  linkedBanks: boolean;
  edits: VenueEdits;
  change(edits: VenueEdits): void;
}) {
  const [section, setSection] = useState('');
  const block =
    config.blocks.find((b) => b.id === (linkedBanks ? 'centre' : section)) ??
    config.blocks[0];
  const blockEdits = block && edits.blocks?.[block.id];
  const seatClass = config.seatingClasses.find(
    (c) => c.id === block?.defaultClass,
  );
  function editBlock(update: BlockEdits) {
    if (block)
      change({
        ...edits,
        blocks: { ...edits.blocks, [block.id]: { ...blockEdits, ...update } },
      });
  }
  return (
    <div className="studio-fields">
      <Select
        label="Venue architecture type"
        value={config.venueType}
        onChange={(e) => {
          const type = e.currentTarget.value as VenueType;
          change({
            ...(linkedBanks && edits),
            type,
            mode,
          });
        }}
      >
        {!venueTypes[config.venueType] && (
          <option value={config.venueType} disabled>
            Existing {config.venueType} layout
          </option>
        )}
        {Object.entries(venueTypes).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      <Select
        label="Seating reservation mode"
        value={mode}
        onChange={(e) =>
          change({ ...edits, mode: e.currentTarget.value as BookingMode })
        }
      >
        <option value="GENERAL_ADMISSION">General admission</option>
        <option value="ASSIGNED_SEATING" disabled={!config.blocks.length}>
          Assigned seating
        </option>
      </Select>
      <div className="studio-pair">
        <Input
          label="Venue width (m)"
          type="number"
          min={1}
          max={400}
          step="any"
          value={edits.width ?? config.dimensions.width}
          onChange={(e) => change({ ...edits, width: e.currentTarget.value })}
        />
        <Input
          label="Venue depth (m)"
          type="number"
          min={1}
          max={400}
          step="any"
          value={edits.depth ?? config.dimensions.depth}
          onChange={(e) => change({ ...edits, depth: e.currentTarget.value })}
        />
      </div>
      <Input
        label="Stage or screen position Z (m)"
        type="number"
        step="any"
        value={edits.screen ?? config.focalGeometry.position[2]}
        onChange={(e) => change({ ...edits, screen: e.currentTarget.value })}
      />
      {block && (
        <>
          {!linkedBanks && (
            <Select
              label="Seating section"
              value={block.id}
              onChange={(e) => setSection(e.currentTarget.value)}
            >
              {config.blocks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </Select>
          )}
          <Input
            label="Row labels (comma-separated)"
            value={blockEdits?.rows ?? block.rowLabels.join(', ')}
            onChange={(e) => editBlock({ rows: e.currentTarget.value })}
          />
          <div className="studio-pair">
            <Input
              label={linkedBanks ? 'Centre seats per row' : 'Seats per row'}
              type="number"
              min={1}
              max={60}
              value={blockEdits?.seats ?? block.seatsPerRow}
              onChange={(e) => editBlock({ seats: e.currentTarget.value })}
            />
            <Select
              label="Primary seating class"
              value={block.defaultClass}
              onChange={(e) =>
                editBlock({
                  seatClass: e.currentTarget.value as SeatingClassId,
                })
              }
            >
              {config.seatingClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>
          {seatClass && (
            <Input
              label="Seat width (m)"
              type="number"
              min={0.35}
              max={2.5}
              step="any"
              value={edits.seatWidths?.[seatClass.id] ?? seatClass.seatWidth}
              hint={
                'Applies to ' + seatClass.label + ' seats throughout the venue.'
              }
              onChange={(e) =>
                change({
                  ...edits,
                  seatWidths: {
                    ...edits.seatWidths,
                    [seatClass.id]: e.currentTarget.value,
                  },
                })
              }
            />
          )}
          {linkedBanks && (
            <p className="studio-help">
              {config.blocks.map((b) => b.seatsPerRow).join(' / ')} seats per
              row across the left, centre and right sections.
            </p>
          )}
        </>
      )}
    </div>
  );
}
