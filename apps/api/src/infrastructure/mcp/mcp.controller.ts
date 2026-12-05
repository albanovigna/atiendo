import { Body, Controller, Inject, Post, UseGuards } from '@nestjs/common';
import { agentTools } from '../../application/agent/tool-catalog.js';
import { ToolExecutor } from '../../application/agent/tool-executor.js';
import { Clock } from '../../application/ports/clock.js';
import { IdGenerator } from '../../application/ports/id-generator.js';
import { BusinessRepository, CustomerRepository } from '../../application/ports/repositories.js';
import { Customer } from '../../domain/identity/customer.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { OwnerGuard } from '../http/owner.guard.js';

type JsonRpc = {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
};

/**
 * Small MCP-compatible JSON-RPC surface (initialize, tools/list, tools/call).
 * Stateless on purpose: enough for a client to discover and call the same business tools
 * the agent uses, without the full streamable session protocol.
 */
@Controller('mcp')
@UseGuards(OwnerGuard)
export class McpController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly tools: ToolExecutor,
    private readonly businesses: BusinessRepository,
    private readonly customers: CustomerRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  @Post()
  async handle(@Body() body: JsonRpc) {
    const id = body.id ?? null;
    try {
      const result = await this.dispatch(body.method ?? '', body.params ?? {});
      return { jsonrpc: '2.0', id, result };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error MCP';
      return { jsonrpc: '2.0', id, error: { code: -32000, message } };
    }
  }

  private async dispatch(method: string, params: Record<string, unknown>) {
    if (method === 'initialize' || method === 'ping') {
      return {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'atiendo', version: '0.1.0' },
      };
    }
    if (method === 'tools/list') {
      return {
        tools: agentTools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          inputSchema: withBusinessSlug(tool.parameters),
        })),
      };
    }
    if (method === 'tools/call') {
      const name = typeof params.name === 'string' ? params.name : '';
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      const businessSlug = typeof args.businessSlug === 'string' ? args.businessSlug : this.config.demoBusinessSlug;
      const business = await this.businesses.findBySlug(businessSlug);
      if (!business) throw new Error('business_not_found');
      const customer = await this.operator(business.id);
      const toolArgs = { ...args };
      delete toolArgs.businessSlug;
      const result = await this.tools.execute(name, toolArgs, {
        businessId: business.id,
        customerId: customer.id,
        customerName: customer.name,
        conversationId: null,
        sourceMessageId: this.ids.next(),
      });
      return { content: [{ type: 'text', text: JSON.stringify(result) }], isError: false };
    }
    throw new Error(`Método MCP no soportado: ${method}`);
  }

  private async operator(businessId: string): Promise<Customer> {
    const existing = await this.customers.findByExternal(businessId, 'web', 'mcp-operator');
    if (existing) return existing;
    const customer = Customer.create({
      id: this.ids.next(),
      businessId,
      name: 'Operador MCP',
      phone: null,
      email: null,
      channel: 'web',
      externalId: 'mcp-operator',
      createdAt: this.clock.now(),
    });
    await this.customers.create(customer);
    return customer;
  }
}

function withBusinessSlug(parameters: Record<string, unknown>): Record<string, unknown> {
  const properties = (parameters.properties as Record<string, unknown> | undefined) ?? {};
  return {
    ...parameters,
    properties: {
      ...properties,
      businessSlug: { type: 'string', description: 'Slug del negocio. Por defecto bicicleteria-sur.' },
    },
  };
}
