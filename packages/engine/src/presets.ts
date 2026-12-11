import type { CargoItemInput, DemoPreset } from './types';

type DemoCargo = Pick<
  CargoItemInput,
  'sku' | 'name' | 'lengthMm' | 'widthMm' | 'heightMm' | 'weightKg' | 'quantity' | 'color'
> & Partial<Omit<CargoItemInput, 'id'>>;

function cargo({ sku, ...item }: DemoCargo): CargoItemInput {
  return {
    id: sku.toLowerCase(),
    sku,
    shape: 'box',
    orientation: 'upright',
    stackable: true,
    fragile: false,
    maxLoadOnTopKg: null,
    maxStackLayers: null,
    stopNumber: 1,
    ...item,
  };
}

export const DEMO_PRESETS: readonly DemoPreset[] = [
  {
    id: 'export-40hc-mixed',
    name: '40ft HC Mixed Export',
    description: 'Five SKUs of palletized stock, cartons, and fragile glassware for two delivery stops.',
    containerId: 'iso-40ft-hc',
    items: [
      cargo({
        sku: 'EXP-HARDWARE', name: 'Palletized hardware', shape: 'pallet',
        lengthMm: 1200, widthMm: 1100, heightMm: 1200,
        weightKg: 330, quantity: 8, color: '#2563eb', stopNumber: 2,
        maxLoadOnTopKg: 400, maxStackLayers: 2, orientation: 'upright_no_rotate',
      }),
      cargo({
        sku: 'EXP-LINEN', name: 'Linen cartons',
        lengthMm: 600, widthMm: 550, heightMm: 300,
        weightKg: 10, quantity: 120, color: '#ea580c', stopNumber: 2,
        maxLoadOnTopKg: 90, orientation: 'upright_no_rotate',
      }),
      cargo({
        sku: 'EXP-FOOTWEAR', name: 'Footwear cartons',
        lengthMm: 600, widthMm: 550, heightMm: 400,
        weightKg: 12, quantity: 96, color: '#059669', stopNumber: 2,
        maxLoadOnTopKg: 85, orientation: 'upright_no_rotate',
      }),
      cargo({
        sku: 'EXP-HOUSEWARES', name: 'Plastic housewares cartons',
        lengthMm: 600, widthMm: 550, heightMm: 500,
        weightKg: 9, quantity: 100, color: '#7c3aed',
        maxLoadOnTopKg: 55, orientation: 'upright_no_rotate',
      }),
      cargo({
        sku: 'EXP-GLASS', name: 'Glassware cartons',
        lengthMm: 600, widthMm: 550, heightMm: 450,
        weightKg: 14, quantity: 12, color: '#0891b2', orientation: 'upright_no_rotate',
        fragile: true, stackable: false, maxLoadOnTopKg: 0,
      }),
    ],
  },
  {
    id: 'bridgestone-tyres-32mxl',
    name: 'Bridgestone Tyre Lacing',
    description: 'Compare three tyre loading patterns in a 32ft MXL with a 100 mm ventilation gap.',
    containerId: 'in-32ft-mxl',
    chimneyGapMm: 100,
    items: [
      cargo({
        sku: 'TYRE-650', name: '650 mm passenger tyres', shape: 'tyre', tyrePattern: 'auto',
        lengthMm: 650, widthMm: 650, heightMm: 215, rimDiameterMm: 357,
        weightKg: 11, quantity: 300, color: '#2563eb', orientation: 'any',
      }),
      cargo({
        sku: 'TYRE-578', name: '185/60R14 passenger tyres', shape: 'tyre', tyrePattern: 'auto',
        lengthMm: 578, widthMm: 578, heightMm: 185, rimDiameterMm: 356,
        weightKg: 8, quantity: 48, color: '#ea580c', orientation: 'any',
      }),
    ],
  },
  {
    id: 'india-fmcg-multistop-17ft',
    name: 'India FMCG Multi-Stop 17ft',
    description: 'Load three grocery deliveries in reverse stop order so the first drop sits near the doors.',
    containerId: 'in-17ft-truck',
    items: [
      cargo({
        sku: 'FMCG-SNACKS', name: 'Packaged snack cartons',
        lengthMm: 500, widthMm: 475, heightMm: 320,
        weightKg: 4, quantity: 72, color: '#d97706',
        maxLoadOnTopKg: 26,
      }),
      cargo({
        sku: 'FMCG-SOAP', name: 'Bar soap cartons',
        lengthMm: 500, widthMm: 475, heightMm: 280,
        weightKg: 8, quantity: 72, color: '#0891b2', stopNumber: 2,
        maxLoadOnTopKg: 50,
      }),
      cargo({
        sku: 'FMCG-CEREAL', name: 'Breakfast cereal cartons',
        lengthMm: 500, widthMm: 475, heightMm: 320,
        weightKg: 5, quantity: 72, color: '#059669', stopNumber: 3,
        maxLoadOnTopKg: 35,
      }),
    ],
  },
  {
    id: 'drums-pallets-20gp',
    name: 'Drums & Pallets 20ft GP',
    description: 'Combine upright steel drums and equipment pallets in a standard 20ft container.',
    containerId: 'iso-20ft-gp',
    items: [
      cargo({
        sku: 'DRUM-200L', name: '200 L lubricant drums', shape: 'cylinder',
        lengthMm: 585, widthMm: 585, heightMm: 880,
        weightKg: 198, quantity: 20, color: '#0891b2',
        maxLoadOnTopKg: 225, maxStackLayers: 2,
      }),
      cargo({
        sku: 'GP-EQUIPMENT', name: 'Palletized pump assemblies', shape: 'pallet',
        lengthMm: 1200, widthMm: 1000, heightMm: 1100,
        weightKg: 340, quantity: 6, color: '#d97706',
        stackable: false, maxLoadOnTopKg: 0,
      }),
    ],
  },
  {
    id: 'india-overweight-32sxl',
    name: 'India Overweight 32ft SXL',
    description: 'A 10,000 kg steel shipment exceeds the 32ft SXL payload limit.',
    containerId: 'in-32ft-sxl',
    items: [
      cargo({
        sku: 'STEEL-500', name: 'Crated steel castings',
        lengthMm: 1100, widthMm: 1000, heightMm: 550,
        weightKg: 500, quantity: 20, color: '#dc2626',
        maxLoadOnTopKg: 600, maxStackLayers: 2,
      }),
    ],
  },
  {
    id: 'multi-container-export',
    name: 'Multi-Container Export',
    description: 'Split a shipment of 38 loaded pallets across standard 20ft containers.',
    containerId: 'iso-20ft-gp',
    options: { multiContainer: true },
    items: [
      cargo({
        sku: 'MC-TEXTILES', name: 'Palletized textile bales', shape: 'pallet',
        lengthMm: 1200, widthMm: 1100, heightMm: 1100,
        weightKg: 380, quantity: 24, color: '#2563eb',
        maxLoadOnTopKg: 600, maxStackLayers: 2, orientation: 'upright_no_rotate',
      }),
      cargo({
        sku: 'MC-FIXTURES', name: 'Palletized store fixtures', shape: 'pallet',
        lengthMm: 1200, widthMm: 1100, heightMm: 1100,
        weightKg: 460, quantity: 14, color: '#ea580c',
        maxLoadOnTopKg: 600, maxStackLayers: 2, orientation: 'upright_no_rotate',
      }),
    ],
  },
];
