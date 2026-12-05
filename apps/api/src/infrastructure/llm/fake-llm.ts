import type { LlmMessage, LlmResponse, LlmToolCall } from '../../application/ports/llm.js';
import { Llm } from '../../application/ports/llm.js';
import { formatArs } from '../../domain/shared/money.js';
import { normalizeText } from '../../domain/shared/text.js';

type ProductHit = {
  name: string;
  sku: string;
  priceLabel?: string;
  priceAmount?: number;
  stock: number;
};

type SlotHit = {
  id: string;
  serviceName?: string;
  label: string;
};

/**
 * Deterministic stand-in for a tool-calling model.
 * It only decides which tool to call. Prices, stock and slots always come from tool results.
 */
export class FakeLlm extends Llm {
  readonly mode = 'fake' as const;

  complete(request: { messages: LlmMessage[] }): Promise<LlmResponse> {
    return Promise.resolve(planFakeCompletion(request.messages));
  }
}

export function planFakeCompletion(messages: LlmMessage[]): LlmResponse {
  const last = messages[messages.length - 1];
  if (last?.role === 'tool') {
    const chained = chainAfterTool(messages);
    if (chained) return chained;
    return { text: narrate(messages), toolCalls: [] };
  }
  return decide(messages);
}

function decide(messages: LlmMessage[]): LlmResponse {
  const text = lastUser(messages);
  const intent = readIntent(text);
  if (!text.trim()) {
    return say('Contame qué necesitás: un producto, un pedido o un turno.');
  }
  if (intent.handoff) {
    return call(messages, 'handoff_to_human', { reason: text.trim() });
  }

  const slots = lastSlots(messages);
  if (slots && intent.selectsSlot && !intent.newSlotSearch) {
    const slot = pickSlot(slots, text);
    return call(messages, 'book_appointment', { slotId: slot.id });
  }

  if (intent.slots) {
    return call(messages, 'list_appointment_slots', { service: extractService(text) });
  }

  const products = lastProducts(messages);
  if (intent.buy || (intent.confirm && products.length === 1 && !intent.slots)) {
    const query = extractProductQuery(text);
    if (query) return call(messages, 'search_products', { query });
    if (products.length === 1) {
      return call(messages, 'create_order', {
        items: [{ productQuery: products[0].name, quantity: quantityOf(text) }],
      });
    }
    if (products.length > 1) {
      return say('Decime cuál de esos productos querés y cuántos.');
    }
    return say('¿Qué producto querés que te anote?');
  }

  if (intent.catalog || intent.question) {
    const query = extractProductQuery(text) || text.trim();
    return call(messages, 'search_products', { query });
  }

  if (intent.greeting) {
    return say(
      `Hola, soy el asistente de ${businessName(messages)}. Puedo decirte precios y stock, armarte un pedido o reservarte un turno. ¿Qué necesitás?`,
    );
  }

  return say(
    'No estoy seguro de haber entendido. Puedo buscar un producto, armarte un pedido o reservar un turno. Si preferís, te paso con alguien del local.',
  );
}

function chainAfterTool(messages: LlmMessage[]): LlmResponse | null {
  const last = messages[messages.length - 1];
  if (last?.role !== 'tool' || !last.name) return null;
  const user = lastUser(messages);
  const intent = readIntent(user);
  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(last.content) as Record<string, unknown>;
  } catch {
    return null;
  }

  if (last.name === 'search_products' && (intent.buy || intent.confirm)) {
    const products = Array.isArray(payload.products) ? (payload.products as ProductHit[]) : [];
    if (products.length === 1) {
      return call(messages, 'create_order', {
        items: [{ productQuery: products[0].name, quantity: quantityOf(user) }],
      });
    }
  }

  if (last.name === 'list_appointment_slots' && intent.bookNow) {
    const slots = Array.isArray(payload.slots) ? (payload.slots as SlotHit[]) : [];
    if (slots.length > 0) {
      const slot = pickSlot(slots, user);
      return call(messages, 'book_appointment', { slotId: slot.id });
    }
  }

  return null;
}

function narrate(messages: LlmMessage[]): string {
  const toolMessages = trailingTools(messages);
  const last = toolMessages[toolMessages.length - 1];
  if (!last) return 'Listo. ¿Necesitás algo más?';
  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(last.content) as Record<string, unknown>;
  } catch {
    return 'Tuve un problema para leer el resultado. ¿Me lo pedís de nuevo?';
  }

  switch (last.name) {
    case 'search_products':
      return narrateProducts(Array.isArray(payload.products) ? (payload.products as ProductHit[]) : []);
    case 'create_order':
      return narrateOrder(payload);
    case 'list_appointment_slots':
      return narrateSlots(payload);
    case 'book_appointment':
      return narrateBooking(payload);
    case 'handoff_to_human':
      return 'Te paso con alguien del local. Apenas puedan te escriben por este mismo chat.';
    default:
      return 'Listo. ¿Querés que siga con otra cosa?';
  }
}

function narrateProducts(products: ProductHit[]): string {
  if (products.length === 0) {
    return 'No encontré nada con esa búsqueda. ¿Me decís el tipo de producto? Por ejemplo casco, luz o una bici urbana.';
  }
  const lines = products.map((product) => {
    const price = product.priceLabel ?? (product.priceAmount != null ? formatArs(product.priceAmount) : '');
    const stock = product.stock <= 0 ? 'agotado' : `quedan ${product.stock}`;
    return `- ${product.name} (${product.sku}): ${price}, ${stock}.`;
  });
  return `Mirá, esto es lo que tengo:\n${lines.join('\n')}\n¿Querés que te arme un pedido?`;
}

function narrateOrder(payload: Record<string, unknown>): string {
  if (payload.ok === false) {
    if (payload.code === 'insufficient_stock') {
      const name = typeof payload.productName === 'string' ? payload.productName : 'ese producto';
      const available = typeof payload.available === 'number' ? payload.available : 0;
      return available <= 0
        ? `${name} está agotado. ¿Buscamos otra cosa?`
        : `De ${name} me quedan ${available}. ¿Ajustamos la cantidad?`;
    }
    if (payload.code === 'ambiguous' && Array.isArray(payload.candidates)) {
      const lines = (payload.candidates as ProductHit[]).map(
        (product) => `- ${product.name} (${product.sku}), ${product.priceLabel ?? ''}, quedan ${product.stock}.`,
      );
      return `Encontré más de uno. Decime cuál:\n${lines.join('\n')}`;
    }
    return typeof payload.message === 'string' ? payload.message : 'No pude armar el pedido.';
  }
  const order = (payload.order ?? {}) as {
    totalLabel?: string;
    customerName?: string;
    items?: { productName?: string; name?: string; quantity?: number }[];
  };
  const items = (order.items ?? [])
    .map((item) => `${item.quantity ?? 1} × ${item.productName ?? item.name ?? 'producto'}`)
    .join(', ');
  return `Listo, te armé el pedido: ${items}. Total ${order.totalLabel ?? ''}, a nombre de ${order.customerName ?? 'vos'}. Queda pendiente para retirar en el local.`;
}

function narrateSlots(payload: Record<string, unknown>): string {
  const slots = Array.isArray(payload.slots) ? (payload.slots as SlotHit[]) : [];
  const service = typeof payload.service === 'string' ? payload.service : 'el taller';
  if (slots.length === 0) {
    return `No me quedan turnos libres para ${service}. ¿Probamos otro servicio o te paso con alguien del local?`;
  }
  const lines = slots.map((slot, index) => `${index + 1}. ${slot.label} (${slot.serviceName ?? service})`);
  return `Para ${service} tengo estos horarios:\n${lines.join('\n')}\nDecime cuál te queda bien.`;
}

function narrateBooking(payload: Record<string, unknown>): string {
  if (payload.ok === false) {
    return typeof payload.message === 'string' ? payload.message : 'Ese turno ya no está libre.';
  }
  const appointment = (payload.appointment ?? {}) as {
    serviceName?: string;
    label?: string;
    customerName?: string;
  };
  return `Quedó reservado: ${appointment.serviceName ?? 'turno'}, ${appointment.label ?? ''}, a nombre de ${appointment.customerName ?? 'vos'}. Te esperamos en el taller.`;
}

function call(messages: LlmMessage[], name: string, args: Record<string, unknown>): LlmResponse {
  const seq = messages.filter((message) => message.role === 'tool').length + 1;
  const toolCall: LlmToolCall = { id: `call_${name}_${seq}`, name, arguments: args };
  return { text: null, toolCalls: [toolCall] };
}

function say(text: string): LlmResponse {
  return { text, toolCalls: [] };
}

function lastUser(messages: LlmMessage[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'user') return messages[index].content;
  }
  return '';
}

function businessName(messages: LlmMessage[]): string {
  const system = messages.find((message) => message.role === 'system')?.content ?? '';
  const match = system.match(/Negocio: (.+)\./);
  return match?.[1] ?? 'el local';
}

function trailingTools(messages: LlmMessage[]): LlmMessage[] {
  const tools: LlmMessage[] = [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === 'tool') {
      tools.push(message);
      continue;
    }
    if (message.role === 'assistant') continue;
    break;
  }
  return tools.reverse();
}

function lastToolPayload(messages: LlmMessage[], name: string): Record<string, unknown> | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === 'tool' && message.name === name) {
      try {
        return JSON.parse(message.content) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function lastProducts(messages: LlmMessage[]): ProductHit[] {
  const payload = lastToolPayload(messages, 'search_products');
  if (!payload || !Array.isArray(payload.products)) return [];
  return payload.products as ProductHit[];
}

function lastSlots(messages: LlmMessage[]): SlotHit[] | null {
  const payload = lastToolPayload(messages, 'list_appointment_slots');
  if (!payload || !Array.isArray(payload.slots)) return null;
  return payload.slots as SlotHit[];
}

function readIntent(text: string): {
  handoff: boolean;
  question: boolean;
  buy: boolean;
  slots: boolean;
  bookNow: boolean;
  selectsSlot: boolean;
  newSlotSearch: boolean;
  catalog: boolean;
  greeting: boolean;
  confirm: boolean;
} {
  const n = normalizeText(text);
  const handoff = /(humano|persona|encargad|asesor|alguien de verdad|alguien real|pasame con)/.test(n);
  const question = /(precio|cuanto sale|cuanto|stock|tienen|tenes|hay |cuesta|catalogo|que tienen|consulta)/.test(n);
  const buy = /(comprar|comprame|encarg|pedido|llevo|mandame|quiero|dame|me llevo)/.test(n) && !question;
  const slots = /(turno|cita|agendar|agenda|reserv|service|revision|freno|armado|taller)/.test(n);
  const bookNow = slots && /(reserv|anota|agend|sacame|el primer|la primer|el segundo|a las \d)/.test(n);
  const selectsSlot = /(el primero|la primera|el segundo|el tercero|reservame|reserva el|a las \d|ese horario|ese turno|dale ese)/.test(
    n,
  );
  const newSlotSearch = /(que turnos|que horarios|hay turno|tienen turno|tenes turno)/.test(n);
  const catalog = /(casco|luz|camara|lubric|bici|bicicleta|rodado|plegable|urbana|producto)/.test(n);
  const greeting = /^(hola|buenas|buen dia|hey|que tal)\b/.test(n) || /(que podes|ayuda|menu)/.test(n);
  const confirm = /^(dale|si|ok|bueno|ese|esa|anota|anotalo)\b/.test(n);
  return { handoff, question, buy, slots, bookNow, selectsSlot, newSlotSearch, catalog, greeting, confirm };
}

function extractService(text: string): string {
  const n = normalizeText(text);
  if (n.includes('freno')) return 'frenos';
  if (n.includes('armado')) return 'armado';
  if (n.includes('transmision') || n.includes('cadena') || n.includes('service')) return 'transmision';
  return '';
}

function extractProductQuery(text: string): string {
  const n = normalizeText(text);
  const known = [
    'casco urbano',
    'casco',
    'luz delantera',
    'luz',
    'camara',
    'lubricante',
    'plegable',
    'rodado 28',
    'rodado 16',
    'infantil',
    'urbana',
    'bicicleta',
    'bici',
  ];
  const hit = known.find((phrase) => n.includes(phrase));
  return hit ?? '';
}

function quantityOf(text: string): number {
  const n = normalizeText(text);
  const words: Record<string, number> = { dos: 2, tres: 3, cuatro: 4, cinco: 5 };
  for (const [word, value] of Object.entries(words)) {
    if (new RegExp(`\\b${word}\\b`).test(n)) return value;
  }
  const match = n.match(/\b(\d{1,2})\b/);
  if (!match) return 1;
  return Math.min(99, Math.max(1, Number(match[1])));
}

function pickSlot(slots: SlotHit[], text: string): SlotHit {
  const n = normalizeText(text);
  if (/segundo|2do/.test(n)) return slots[1] ?? slots[0];
  if (/tercero/.test(n)) return slots[2] ?? slots[0];
  const time = n.match(/(?:a las|las) (\d{1,2})(?::(\d{2}))?/);
  if (time) {
    const hour = time[1].padStart(2, '0');
    const minute = time[2] ?? '00';
    const found = slots.find((slot) => slot.label.includes(`${hour}:${minute}`));
    if (found) return found;
  }
  return slots[0];
}
