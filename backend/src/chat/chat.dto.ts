import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class AskDto {
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  question: string;

  /** Limit the search to one document. Leave out to search all of the user's documents. */
  @IsOptional()
  @IsUUID()
  documentId?: string;

  /** Continue an existing conversation. Leave out to start a new one. */
  @IsOptional()
  @IsUUID()
  conversationId?: string;
}
