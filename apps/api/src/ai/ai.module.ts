import { Module } from '@nestjs/common';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { AiService } from './ai.service.js';
import { Gemini, modelNames } from './gemini.js';
import { LANGUAGE_MODELS, type LanguageModel } from './language-model.js';

@Module({
  providers: [
    AiService,
    {
      provide: LANGUAGE_MODELS,
      inject: [ENVIRONMENT],
      useFactory: ({ GEMINI_API_KEY }: Environment): LanguageModel[] =>
        GEMINI_API_KEY ? modelNames.map((name) => new Gemini(GEMINI_API_KEY, name)) : [],
    },
  ],
  exports: [AiService],
})
export class AiModule {}
