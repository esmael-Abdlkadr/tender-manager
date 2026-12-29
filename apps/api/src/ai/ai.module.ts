import { Module } from '@nestjs/common';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { AiService } from './ai.service.js';
import { Gemini, modelNames } from './gemini.js';
import { LANGUAGE_MODELS, type LanguageModels, type Speed } from './language-model.js';

@Module({
  providers: [
    AiService,
    {
      provide: LANGUAGE_MODELS,
      inject: [ENVIRONMENT],
      useFactory: ({ GEMINI_API_KEY }: Environment): LanguageModels => {
        const connect = (speed: Speed, names: readonly string[]) =>
          GEMINI_API_KEY ? names.map((name) => new Gemini(GEMINI_API_KEY, name, speed)) : [];
        return {
          careful: connect('careful', modelNames.careful),
          quick: connect('quick', modelNames.quick),
        };
      },
    },
  ],
  exports: [AiService],
})
export class AiModule {}
