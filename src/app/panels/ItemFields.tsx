import { FURNITURE_KINDS, FURNITURE_TYPES, LIMITS, type Furniture } from '../../rooms/model';
import { turnFurniture } from '../../editor/PlanEditor';
import { Button, LengthField, SelectField, TextField } from '../../ui/controls';
import { useStudio } from '../state';

export function FurnitureSize({ item }: { item: Furniture }) {
  const { edit } = useStudio();
  const change = (next: Partial<Furniture>) => {
    edit((r) => ({
      ...r,
      furniture: r.furniture.map((f) => (f.id === item.id ? { ...f, ...next } : f)),
    }));
  };
  const [min, max] = LIMITS.furnitureSide;
  return (
    <div className="fields-3">
      <LengthField
        label="Width"
        value={item.width}
        min={min}
        max={max}
        onChange={(width) => {
          change({ width });
        }}
      />
      <LengthField
        label="Depth"
        value={item.depth}
        min={min}
        max={max}
        onChange={(depth) => {
          change({ depth });
        }}
      />
      <LengthField
        label="Height"
        value={item.height}
        min={LIMITS.furnitureHeight[0]}
        max={LIMITS.furnitureHeight[1]}
        onChange={(height) => {
          change({ height });
        }}
      />
    </div>
  );
}

export function FurnitureFields({ item }: { item: Furniture }) {
  const { edit } = useStudio();
  const change = (next: Partial<Furniture>) => {
    edit((r) => ({
      ...r,
      furniture: r.furniture.map((f) => (f.id === item.id ? { ...f, ...next } : f)),
    }));
  };
  return (
    <>
      <div className="fields-2">
        <TextField
          label="Name"
          value={item.name}
          onChange={(name) => {
            change({ name });
          }}
        />
        <SelectField
          label="Type"
          value={item.kind}
          options={FURNITURE_KINDS.map((value) => ({ value, label: FURNITURE_TYPES[value].label }))}
          onChange={(kind) => {
            change({ kind });
          }}
        />
      </div>
      <FurnitureSize item={item} />
      <div className="row">
        <Button
          icon="turn"
          onClick={() => {
            edit((r) => turnFurniture(r, item.id));
          }}
        >
          Turn
        </Button>
        <Button
          icon="trash"
          onClick={() => {
            edit((r) => ({ ...r, furniture: r.furniture.filter((f) => f.id !== item.id) }));
          }}
        >
          Remove
        </Button>
      </div>
    </>
  );
}
