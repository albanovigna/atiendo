import { describe, expect, it } from 'vitest';
import { parseWhatsAppWebhook, readVerifyChallenge } from './whatsapp-parser.js';

const payload = {
  object: 'whatsapp_business_account',
  entry: [
    {
      changes: [
        {
          value: {
            metadata: { phone_number_id: '123' },
            contacts: [{ wa_id: '5493415550000', profile: { name: 'Lucía' } }],
            messages: [
              {
                from: '5493415550000',
                id: 'wamid.1',
                type: 'text',
                text: { body: '¿Tienen cascos?' },
              },
              { from: '5493415550000', id: 'wamid.2', type: 'image', image: { id: 'img' } },
            ],
          },
        },
      ],
    },
  ],
};

describe('WhatsApp parser', () => {
  it('keeps text messages and drops everything else', () => {
    expect(parseWhatsAppWebhook(payload)).toEqual([
      {
        messageId: 'wamid.1',
        from: '5493415550000',
        name: 'Lucía',
        text: '¿Tienen cascos?',
        phoneNumberId: '123',
      },
    ]);
  });

  it('echoes the challenge only when the verify token matches', () => {
    expect(
      readVerifyChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': 'secret', 'hub.challenge': 'abc' }, 'secret'),
    ).toBe('abc');
    expect(
      readVerifyChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': 'nope', 'hub.challenge': 'abc' }, 'secret'),
    ).toBeNull();
  });
});
