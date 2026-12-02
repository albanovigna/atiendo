export type WhatsAppInbound = {
  messageId: string;
  from: string;
  name: string;
  text: string;
  phoneNumberId: string;
};

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null;
}

/**
 * Reads a Meta WhatsApp Cloud API webhook body and returns text messages.
 * Status callbacks and non-text messages are ignored.
 */
export function parseWhatsAppWebhook(body: unknown): WhatsAppInbound[] {
  if (!isRecord(body) || !Array.isArray(body.entry)) return [];
  const messages: WhatsAppInbound[] = [];
  for (const entry of body.entry) {
    if (!isRecord(entry) || !Array.isArray(entry.changes)) continue;
    for (const change of entry.changes) {
      if (!isRecord(change) || !isRecord(change.value)) continue;
      const value = change.value;
      const metadata = isRecord(value.metadata) ? value.metadata : {};
      const phoneNumberId = typeof metadata.phone_number_id === 'string' ? metadata.phone_number_id : '';
      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      const nameByWaId = new Map<string, string>();
      for (const contact of contacts) {
        if (!isRecord(contact) || typeof contact.wa_id !== 'string') continue;
        const profile = isRecord(contact.profile) ? contact.profile : {};
        const name = typeof profile.name === 'string' ? profile.name : contact.wa_id;
        nameByWaId.set(contact.wa_id, name);
      }
      if (!Array.isArray(value.messages)) continue;
      for (const message of value.messages) {
        if (!isRecord(message) || message.type !== 'text' || !isRecord(message.text)) continue;
        if (typeof message.from !== 'string' || typeof message.id !== 'string') continue;
        if (typeof message.text.body !== 'string' || !message.text.body.trim()) continue;
        messages.push({
          messageId: message.id,
          from: message.from,
          name: nameByWaId.get(message.from) ?? message.from,
          text: message.text.body.trim(),
          phoneNumberId,
        });
      }
    }
  }
  return messages;
}

export function readVerifyChallenge(query: Record<string, unknown>, expectedToken: string): string | null {
  const mode = query['hub.mode'];
  const token = query['hub.verify_token'];
  const challenge = query['hub.challenge'];
  if (mode !== 'subscribe' || typeof challenge !== 'string') return null;
  if (!expectedToken || token !== expectedToken) return null;
  return challenge;
}
