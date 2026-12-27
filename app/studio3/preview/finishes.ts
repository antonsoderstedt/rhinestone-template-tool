// Optical settings are local to the preview, never part of a project file.
export const fabrics = {
  jersey: { label: 'Jersey', roughness: 0.79, sheen: 0.09, grain: 0.035, stiffness: 0.38, direction: 0.08 },
  canvas: { label: 'Canvas', roughness: 0.92, sheen: 0.045, grain: 0.078, stiffness: 0.88, direction: 0 },
  fleece: { label: 'Fleece', roughness: 0.96, sheen: 0.21, grain: 0.06, stiffness: 0.63, direction: 0.02 },
  denim: { label: 'Denim', roughness: 0.83, sheen: 0.075, grain: 0.087, stiffness: 0.84, direction: -0.65 },
  rib: { label: 'Ribbstickat', roughness: 0.87, sheen: 0.13, grain: 0.11, stiffness: 0.48, direction: 0 },
  satin: { label: 'Satin', roughness: 0.4, sheen: 0.37, grain: 0.012, stiffness: 0.24, direction: 0.48 },
};
export const lighting = {
  studio: {
    label: 'Studio',
    centre: '#fefefe',
    edge: '#ced0d5',
    key: 0xfff8f3,
    rim: 0xd5e0ff,
    fill: 1.08,
    back: 1.56,
  },
  daylight: {
    label: 'Dagsljus',
    centre: '#faf9f5',
    edge: '#c2c6c5',
    key: 0xffefd7,
    rim: 0xc9e1ff,
    fill: 1.48,
    back: 0.74,
  },
  dusk: {
    label: 'Kvällsljus',
    centre: '#877876',
    edge: '#39333c',
    key: 0xffd4a9,
    rim: 0xfbaf92,
    fill: 0.73,
    back: 2.28,
  },
  dark: {
    label: 'Scenljus',
    centre: '#47485b',
    edge: '#10101c',
    key: 0xe2eaff,
    rim: 0xa1c1ff,
    fill: 0.44,
    back: 3.48,
  },
};
export type Fabric = keyof typeof fabrics;
export type Lighting = keyof typeof lighting;
