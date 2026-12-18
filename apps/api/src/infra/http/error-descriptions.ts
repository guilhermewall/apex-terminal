import { ErrorCode } from '@apex/contracts';

/**
 * Quando cada código do catálogo aparece, para a documentação OpenAPI (não é a mensagem
 * devolvida em `message`, que pode variar por caso). `Record<ErrorCode, string>` obriga a
 * documentar todo código novo do catálogo.
 */
export const errorDescriptions: Record<ErrorCode, string> = {
  [ErrorCode.VALIDATION_ERROR]:
    'Dados de entrada inválidos; `fields` aponta cada campo e o motivo.',
  [ErrorCode.UNAUTHENTICATED]: 'Sem token de acesso, token inválido ou usuário inexistente.',
  [ErrorCode.TOKEN_EXPIRED]: 'Token de acesso expirado: renove a sessão com o refresh token.',
  [ErrorCode.INVALID_CREDENTIALS]: 'E-mail ou senha incorretos.',
  [ErrorCode.INVALID_REFRESH_TOKEN]:
    'Refresh token desconhecido, expirado ou revogado (reuso fora da tolerância revoga a família).',
  [ErrorCode.REFRESH_TOKEN_ROTATED]:
    'O refresh token acabou de ser trocado por outra aba (dentro da tolerância): tente de novo.',
  [ErrorCode.FORBIDDEN_ACTION]: 'O papel do usuário não permite esta ação.',
  [ErrorCode.RESERVATION_NOT_FOUND]: 'Reserva não encontrada.',
  [ErrorCode.SLOT_NOT_FOUND]: 'Slot não encontrado.',
  [ErrorCode.RESOURCE_NOT_FOUND]: 'Recurso não encontrado.',
  [ErrorCode.SLOT_ALREADY_BOOKED]: 'Outra reserva já ocupa este horário.',
  [ErrorCode.SLOT_NOT_AVAILABLE]: 'O horário não está mais disponível (já ocupado ou removido).',
  [ErrorCode.SLOT_OVERLAP]: 'O recurso já tem um slot que se sobrepõe a esta janela.',
  [ErrorCode.SLOT_HAS_RESERVATIONS]: 'O slot tem reservas ativas e não pode ser removido.',
  [ErrorCode.CONCURRENT_OPERATION]:
    'Outra operação está em andamento neste horário (ou requisição idêntica em curso). Tente novamente.',
  [ErrorCode.IDEMPOTENCY_KEY_REUSED]: 'A chave de idempotência já foi usada com outro corpo.',
  [ErrorCode.SLOT_ALREADY_STARTED]: 'O horário já começou.',
  [ErrorCode.SLOT_IN_PAST]: 'Não é possível criar um slot no passado.',
  [ErrorCode.INVALID_STATUS_TRANSITION]: 'A reserva não pode ir do status atual para o pedido.',
  [ErrorCode.RESERVATION_IMMUTABLE]: 'Reservas concluídas ou canceladas não podem ser alteradas.',
  [ErrorCode.CANCELLATION_WINDOW_CLOSED]:
    'O cancelamento só é permitido até 4 horas antes do início.',
  [ErrorCode.CHECK_IN_WINDOW]:
    'O check-in só é permitido de 2 horas antes do início até o fim do horário.',
  [ErrorCode.RESERVATION_NOT_STARTED]: 'A reserva só pode ser concluída depois do início.',
  [ErrorCode.PARTY_SIZE_EXCEEDS_CAPACITY]: 'O número de pessoas passa da capacidade do recurso.',
  [ErrorCode.PARTY_SIZE_REQUIRED]: 'Este recurso exige o número de pessoas.',
  [ErrorCode.RATE_LIMITED]: 'Muitas tentativas: aguarde o tempo do header `Retry-After`.',
  [ErrorCode.TOO_MANY_STREAMS]:
    'O usuário já tem 5 streams de tempo real abertos: feche um antes de abrir outro.',
  [ErrorCode.INTERNAL_ERROR]: 'Erro inesperado no servidor.',
};
