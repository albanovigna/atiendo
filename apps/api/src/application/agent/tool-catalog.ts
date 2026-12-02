import type { LlmToolDefinition } from '../ports/llm.js';

const object = (properties: Record<string, unknown>, required: string[]): Record<string, unknown> => ({
  type: 'object',
  additionalProperties: false,
  properties,
  required,
});

export const agentTools: LlmToolDefinition[] = [
  {
    name: 'search_products',
    description:
      'Busca productos activos del negocio por nombre, SKU o descripción. Devuelve precio y stock reales. No inventa resultados.',
    parameters: object(
      {
        query: { type: 'string', description: 'Texto corto, por ejemplo "casco urbano" o "BICI-U28".' },
      },
      ['query'],
    ),
  },
  {
    name: 'create_order',
    description:
      'Arma un pedido con uno o más productos y descuenta stock. Usala solo cuando la persona quiere comprar, no para una consulta de precio.',
    parameters: object(
      {
        items: {
          type: 'array',
          minItems: 1,
          items: object(
            {
              productQuery: { type: 'string', description: 'Nombre o SKU exacto si ya se conoce.' },
              quantity: { type: 'integer', minimum: 1, maximum: 99 },
            },
            ['productQuery', 'quantity'],
          ),
        },
        notes: { type: 'string' },
      },
      ['items'],
    ),
  },
  {
    name: 'list_appointment_slots',
    description: 'Lista los próximos turnos libres del taller. Se puede filtrar por servicio.',
    parameters: object(
      {
        service: {
          type: 'string',
          description: 'Por ejemplo "transmisión", "frenos" o "armado". Vacío lista todo.',
        },
      },
      [],
    ),
  },
  {
    name: 'book_appointment',
    description: 'Reserva un turno libre. Preferí slotId si ya listaste horarios.',
    parameters: object(
      {
        slotId: { type: 'string' },
        service: { type: 'string', description: 'Servicio, si no hay slotId. Reserva el primer horario libre.' },
        notes: { type: 'string' },
      },
      [],
    ),
  },
  {
    name: 'handoff_to_human',
    description: 'Pasa la conversación a una persona del local. Usala si lo piden o si no podés resolverlo.',
    parameters: object(
      {
        reason: { type: 'string' },
      },
      ['reason'],
    ),
  },
];

export const AGENT_TOOL_NAMES = agentTools.map((tool) => tool.name);
