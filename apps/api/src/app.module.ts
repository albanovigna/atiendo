import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AgentOrchestrator } from './application/agent/agent-orchestrator.js';
import { ToolExecutor } from './application/agent/tool-executor.js';
import { ListProductsUseCase, SearchProductsUseCase, UpsertProductUseCase } from './application/catalog/catalog.use-cases.js';
import {
  GetConversationUseCase,
  ListConversationsUseCase,
  PostOwnerMessageUseCase,
  ReceiveCustomerMessageUseCase,
  StartConversationUseCase,
} from './application/conversations/conversation.use-cases.js';
import { HandoffConversationUseCase } from './application/conversations/handoff.use-case.js';
import { ProcessInboundMessageUseCase } from './application/conversations/process-inbound.use-case.js';
import { Clock, SystemClock } from './application/ports/clock.js';
import { EventBus } from './application/ports/event-bus.js';
import { IdGenerator, UuidGenerator } from './application/ports/id-generator.js';
import { InboundQueue } from './application/ports/inbound-queue.js';
import { Llm } from './application/ports/llm.js';
import {
  AppointmentRepository,
  BusinessRepository,
  ConversationRepository,
  CustomerRepository,
  OrderRepository,
  ProductRepository,
} from './application/ports/repositories.js';
import { CreateOrderUseCase, ListOrdersUseCase, UpdateOrderStatusUseCase } from './application/sales/sales.use-cases.js';
import {
  BookAppointmentUseCase,
  CancelAppointmentUseCase,
  ListAppointmentSlotsUseCase,
  ListAppointmentsUseCase,
} from './application/scheduling/scheduling.use-cases.js';
import { APP_CONFIG, loadConfig } from './infrastructure/config/env.js';
import { ApiExceptionFilter } from './infrastructure/http/http.exceptions.js';
import { HealthController } from './infrastructure/http/health.controller.js';
import { OwnerController } from './infrastructure/http/owner.controller.js';
import { PublicChatController } from './infrastructure/http/public-chat.controller.js';
import { WhatsAppController } from './infrastructure/http/whatsapp.controller.js';
import { createLlm } from './infrastructure/llm/create-llm.js';
import { McpController } from './infrastructure/mcp/mcp.controller.js';
import {
  InboundMessageConsumer,
  RabbitConnection,
  RabbitEventBus,
  RabbitInboundQueue,
} from './infrastructure/messaging/rabbitmq.js';
import {
  PrismaAppointmentRepository,
  PrismaBusinessRepository,
  PrismaConversationRepository,
  PrismaCustomerRepository,
  PrismaOrderRepository,
  PrismaProductRepository,
} from './infrastructure/persistence/prisma.repositories.js';
import { PrismaService } from './infrastructure/persistence/prisma.service.js';

@Module({
  providers: [
    { provide: APP_CONFIG, useFactory: () => loadConfig() },
    { provide: Clock, useClass: SystemClock },
    { provide: IdGenerator, useClass: UuidGenerator },
    PrismaService,
    { provide: BusinessRepository, useClass: PrismaBusinessRepository },
    { provide: CustomerRepository, useClass: PrismaCustomerRepository },
    { provide: ProductRepository, useClass: PrismaProductRepository },
    { provide: ConversationRepository, useClass: PrismaConversationRepository },
    { provide: OrderRepository, useClass: PrismaOrderRepository },
    { provide: AppointmentRepository, useClass: PrismaAppointmentRepository },
    RabbitConnection,
    { provide: InboundQueue, useClass: RabbitInboundQueue },
    { provide: EventBus, useClass: RabbitEventBus },
    {
      provide: Llm,
      useFactory: createLlm,
      inject: [APP_CONFIG],
    },
    SearchProductsUseCase,
    ListProductsUseCase,
    UpsertProductUseCase,
    CreateOrderUseCase,
    ListOrdersUseCase,
    UpdateOrderStatusUseCase,
    ListAppointmentSlotsUseCase,
    BookAppointmentUseCase,
    ListAppointmentsUseCase,
    CancelAppointmentUseCase,
    StartConversationUseCase,
    GetConversationUseCase,
    ListConversationsUseCase,
    ReceiveCustomerMessageUseCase,
    PostOwnerMessageUseCase,
    HandoffConversationUseCase,
    ToolExecutor,
    AgentOrchestrator,
    ProcessInboundMessageUseCase,
    InboundMessageConsumer,
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
  controllers: [HealthController, PublicChatController, OwnerController, WhatsAppController, McpController],
})
export class AppModule {}
