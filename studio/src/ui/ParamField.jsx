import {useState} from 'react';

const Num = ({f, value, onChange}) => (
  <div className="num">
    <input type="range" min={f.min} max={f.max} step={f.step} value={value ?? 0} onChange={(e) => onChange(Number(e.target.value))} />
    <input
      type="number"
      min={f.min}
      max={f.max}
      step={f.step}
      value={value ?? 0}
      onChange={(e) => e.target.value !== '' && onChange(Number(e.target.value))}
    />
    {f.unit && <span className="unit">{f.unit}</span>}
  </div>
);

export const ParamField = ({f, value, onChange}) => {
  let control;
  switch (f.type) {
    case 'number':
      control = <Num f={f} value={value} onChange={onChange} />;
      break;
    case 'color':
      control = (
        <div className="color">
          <input type="color" value={(value || '#000000').slice(0, 7)} onChange={(e) => onChange(e.target.value + (value?.slice(7) ?? ''))} />
          <input type="text" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
        </div>
      );
      break;
    case 'select':
      control = (
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {f.options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      );
      break;
    case 'bool':
      control = (
        <label className="switch">
          <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
          <span />
        </label>
      );
      break;
    case 'textarea':
      control = <textarea rows={2} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
      break;
    default:
      control = <input type="text" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  }
  return (
    <div className={`field field-${f.type}`} title={f.hint}>
      <label>{f.label}</label>
      {control}
    </div>
  );
};

// 按 group 分组渲染一组参数
export const ParamGroups = ({schema, values, onChange}) => {
  const groups = [];
  for (const f of schema) {
    const g = groups.find((x) => x.name === (f.group ?? '参数'));
    if (g) g.fields.push(f);
    else groups.push({name: f.group ?? '参数', fields: [f]});
  }
  return groups.map((g) => <Group key={g.name} g={g} values={values} onChange={onChange} />);
};

const Group = ({g, values, onChange}) => {
  const [open, setOpen] = useState(true);
  return (
    <div className="group">
      <div className="group-head" onClick={() => setOpen(!open)}>
        <span>{g.name}</span>
        <span className="muted">{open ? '−' : '+'}</span>
      </div>
      {open &&
        g.fields.map((f) => <ParamField key={f.key} f={f} value={values[f.key]} onChange={(v) => onChange(f.key, v)} />)}
    </div>
  );
};
