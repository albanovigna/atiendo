import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { ZodError } from 'zod';
import { DomainError } from '../../domain/shared/domain-error.js';
import { QueueUnavailableError } from '../../application/ports/inbound-queue.js';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const mapped = mapException(exception);
    if (mapped.status >= 500) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }
    response.status(mapped.status).json({ error: mapped.message });
  }
}

function mapException(exception: unknown): { status: number; message: string } {
  if (exception instanceof HttpException) {
    const body = exception.getResponse();
    const message = typeof body === 'string' ? body : ((body as { message?: string | string[] }).message ?? exception.message);
    return { status: exception.getStatus(), message: Array.isArray(message) ? message.join(' ') : message };
  }
  if (exception instanceof ZodError) {
    return { status: HttpStatus.BAD_REQUEST, message: exception.issues.map((issue) => issue.message).join(' ') };
  }
  if (exception instanceof DomainError) {
    return { status: HttpStatus.BAD_REQUEST, message: exception.message };
  }
  if (exception instanceof QueueUnavailableError) {
    return { status: HttpStatus.SERVICE_UNAVAILABLE, message: exception.message };
  }
  if (exception instanceof Error) {
    switch (exception.message) {
      case 'business_not_found':
        return { status: HttpStatus.NOT_FOUND, message: 'No encontré ese negocio.' };
      case 'conversation_not_found':
        return { status: HttpStatus.NOT_FOUND, message: 'No encontré esa conversación.' };
      case 'product_not_found':
        return { status: HttpStatus.NOT_FOUND, message: 'No encontré ese producto.' };
      case 'order_not_found':
        return { status: HttpStatus.NOT_FOUND, message: 'No encontré ese pedido.' };
      case 'appointment_not_found':
        return { status: HttpStatus.NOT_FOUND, message: 'No encontré ese turno.' };
      case 'sku_taken':
        return { status: HttpStatus.CONFLICT, message: 'Ese SKU ya existe.' };
      default:
        break;
    }
  }
  return { status: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Algo salió mal. Probá de nuevo en un momento.' };
}
