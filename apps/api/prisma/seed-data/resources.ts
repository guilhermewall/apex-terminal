import type { ResourceType } from '@apex/contracts';
import { deterministicUuid } from './ids';

export interface SeedResource {
  id: string;
  slug: string;
  name: string;
  type: ResourceType;
  capacity: number | null;
  capacityLabel: string | null;
  location: string;
  description: string;
  amenities: string[];
  coverImage: string;
  gallery: string[];
}

type Input = Omit<SeedResource, 'id' | 'coverImage' | 'gallery'> & { images?: number };

/** Capa e galeria seguem /resources/<slug>/cover.webp, 1.webp… (espaços: capa + 2 fotos; serviços: só a capa). */
const resource = ({ images = 2, ...rest }: Input): SeedResource => ({
  ...rest,
  id: deterministicUuid(`resource:${rest.slug}`),
  coverImage: `/resources/${rest.slug}/cover.webp`,
  gallery: Array.from({ length: images }, (_, i) => `/resources/${rest.slug}/${i + 1}.webp`),
});

/** Os 13 recursos da spec (seção 7). */
export const SEED_RESOURCES: readonly SeedResource[] = [
  resource({
    slug: 'sala-vip-aurora',
    name: 'Sala VIP Aurora',
    type: 'VIP_LOUNGE',
    capacity: 12,
    capacityLabel: null,
    location: 'Terminal 1, piso superior',
    description:
      'Sala de recepção com vista para a pista, indicada para tripulações e passageiros em conexão curta. Atendimento de bordo e sala de reunião reservada.',
    amenities: ['Wi-Fi dedicado', 'Bar e café', 'Sala de reunião', 'Vista para a pista'],
  }),
  resource({
    slug: 'sala-vip-boreal',
    name: 'Sala VIP Boreal',
    type: 'VIP_LOUNGE',
    capacity: 6,
    capacityLabel: null,
    location: 'Terminal 1, piso superior',
    description:
      'Sala reservada e silenciosa para grupos pequenos, com acesso direto ao embarque executivo.',
    amenities: ['Wi-Fi dedicado', 'Café e petiscos', 'Acesso direto ao embarque'],
  }),
  resource({
    slug: 'sala-vip-austral',
    name: 'Sala VIP Austral',
    type: 'VIP_LOUNGE',
    capacity: 20,
    capacityLabel: null,
    location: 'Terminal 2, térreo',
    description:
      'Salão amplo para comitivas e eventos de recepção, com ambientes separados e serviço de alimentação completo.',
    amenities: ['Wi-Fi dedicado', 'Restaurante', 'Ambientes reservados', 'Estacionamento coberto'],
  }),
  resource({
    slug: 'gate-e1',
    name: 'Gate E1',
    type: 'GATE',
    capacity: 16,
    capacityLabel: null,
    location: 'Terminal 1, pier leste',
    description: 'Gate de embarque executivo com acesso direto à posição de pátio.',
    amenities: ['Embarque direto ao pátio', 'Controle de documentos', 'Sala de espera'],
  }),
  resource({
    slug: 'gate-e2',
    name: 'Gate E2',
    type: 'GATE',
    capacity: 16,
    capacityLabel: null,
    location: 'Terminal 1, pier leste',
    description: 'Gate de embarque executivo ao lado do E1, para operações simultâneas.',
    amenities: ['Embarque direto ao pátio', 'Controle de documentos', 'Sala de espera'],
  }),
  resource({
    slug: 'gate-e4',
    name: 'Gate E4',
    type: 'GATE',
    capacity: 16,
    capacityLabel: null,
    location: 'Terminal 2, pier leste',
    description: 'Gate de embarque executivo do Terminal 2, com sala de espera privativa.',
    amenities: ['Embarque direto ao pátio', 'Controle de documentos', 'Sala de espera privativa'],
  }),
  resource({
    slug: 'hangar-1',
    name: 'Hangar 1',
    type: 'HANGAR',
    capacity: null,
    capacityLabel: '1 aeronave',
    location: 'Pátio sul',
    description: 'Hangar para jatos de médio porte, com ponte rolante e energia de solo.',
    amenities: ['Energia de solo (GPU)', 'Ponte rolante', 'Vigilância 24h'],
  }),
  resource({
    slug: 'hangar-3',
    name: 'Hangar 3',
    type: 'HANGAR',
    capacity: null,
    capacityLabel: '1 aeronave',
    location: 'Pátio sul',
    description: 'Hangar para aeronaves de grande porte, com portão de 24 m de largura.',
    amenities: ['Energia de solo (GPU)', 'Portão de 24 m', 'Vigilância 24h'],
  }),
  resource({
    slug: 'hangar-5',
    name: 'Hangar 5',
    type: 'HANGAR',
    capacity: null,
    capacityLabel: '1 aeronave',
    location: 'Pátio norte',
    description: 'Hangar climatizado para pernoite e manutenção leve.',
    amenities: ['Climatizado', 'Energia de solo (GPU)', 'Oficina de apoio'],
  }),
  resource({
    slug: 'abastecimento-jet-a1',
    name: 'Abastecimento Jet A-1',
    type: 'FUEL',
    capacity: null,
    capacityLabel: null,
    location: 'Posto de combustível, pátio',
    description:
      'Abastecimento de querosene de aviação Jet A-1 por caminhão-tanque, com certificado de qualidade.',
    amenities: ['Caminhão-tanque', 'Certificado de qualidade', 'Atendimento 24h'],
    images: 0,
  }),
  resource({
    slug: 'catering-de-bordo',
    name: 'Catering de bordo',
    type: 'CATERING',
    capacity: null,
    capacityLabel: null,
    location: 'Cozinha de apoio, pátio',
    description: 'Refeições e bebidas entregues a bordo, com cardápio definido na reserva.',
    amenities: ['Cardápio sob medida', 'Entrega a bordo', 'Opções especiais de dieta'],
    images: 0,
  }),
  resource({
    slug: 'handling',
    name: 'Handling',
    type: 'HANDLING',
    capacity: null,
    capacityLabel: null,
    location: 'Pátio, posição da aeronave',
    description:
      'Apoio de pista: calços, escada, energia e orientação de pátio na chegada e na partida.',
    amenities: ['Escada de bordo', 'Energia de solo', 'Orientação de pátio'],
    images: 0,
  }),
  resource({
    slug: 'bagagens',
    name: 'Bagagens',
    type: 'HANDLING',
    capacity: null,
    capacityLabel: null,
    location: 'Terminal de bagagens',
    description:
      'Recebimento, conferência e carregamento de bagagens da tripulação e dos passageiros.',
    amenities: ['Conferência', 'Carregamento a bordo', 'Entrega no veículo'],
    images: 0,
  }),
];
