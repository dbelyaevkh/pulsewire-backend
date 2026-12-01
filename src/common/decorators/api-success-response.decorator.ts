import { applyDecorators, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';

type ApiSuccessResponseOption = {
    isArray?: boolean;
};

export function ApiSuccessResponse(
    status: number,
    model: Type<unknown>,
    { isArray = false }: ApiSuccessResponseOption = {},
) {
    const itemSchema = { $ref: getSchemaPath(model) };

    return applyDecorators(
        ApiExtraModels(model),
        ApiResponse({
            status,
            schema: {
                type: 'object',
                required: ['success', 'data', 'error'],
                properties: {
                    success: { type: 'boolean', enum: [true] },
                    data: isArray
                        ? { type: 'array', items: itemSchema }
                        : itemSchema,
                    error: { type: 'string', nullable: true, enum: [null] },
                },
            },
        }),
    );
}
