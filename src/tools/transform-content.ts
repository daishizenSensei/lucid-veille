import { Type } from '@sinclair/typebox';
import type { PluginConfig, ContentFormat, ContentTransformer } from '../types/index.js';
import { emit } from '../saas/event-bus.js';
import { log } from '../utils/logger.js';

export interface TransformContentDeps {
  config: PluginConfig;
  transformerRegistry: Map<ContentFormat, ContentTransformer>;
}

export function createTransformContentTool(deps: TransformContentDeps) {
  return {
    name: 'veille_transform_content' as const,
    description: 'Transform a digest into a specific content format (blog post, X thread, LinkedIn post, or newsletter). Returns prompt data for the agent LLM to produce the transformed content.',
    parameters: Type.Object({
      digest_markdown: Type.String({ description: 'Markdown content of the digest to transform' }),
      digest_title: Type.String({ description: 'Title of the digest' }),
      format: Type.Union([
        Type.Literal('blog_post'),
        Type.Literal('x_thread'),
        Type.Literal('linkedin_post'),
        Type.Literal('newsletter'),
      ], { description: 'Target content format' }),
    }, { additionalProperties: false }),
    execute: async (params: {
      digest_markdown: string;
      digest_title: string;
      format: ContentFormat;
    }): Promise<object> => {
      try {
        const { config, transformerRegistry } = deps;
        const transformer = transformerRegistry.get(params.format);

        if (!transformer) {
          return {
            _action: 'transform_content',
            error: `No transformer registered for format "${params.format}". Available formats: ${[...transformerRegistry.keys()].join(', ')}`,
          };
        }

        log.info(`Transforming digest "${params.digest_title}" to ${params.format}`);

        const promptData = transformer.buildPrompt({
          digestMarkdown: params.digest_markdown,
          digestTitle: params.digest_title,
          format: params.format,
          language: config.language,
        });

        log.info(`Transform prompt built for format ${params.format}`);

        await emit('content.transformed', config.tenantId, { format: params.format, title: params.digest_title }).catch(err =>
          log.error('Event emit error (content.transformed):', err),
        );

        return {
          _action: 'transform_content',
          format: promptData.format,
          title: params.digest_title,
          prompt: {
            systemPrompt: promptData.systemPrompt,
            userPrompt: promptData.userPrompt,
          },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        log.error('veille_transform_content failed', msg);
        return {
          _action: 'transform_content',
          error: `Error transforming content: ${msg}`,
        };
      }
    },
  };
}
