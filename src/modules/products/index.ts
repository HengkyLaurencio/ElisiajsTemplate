import { authPlugin } from '@common/plugins/auth';
import { errorSchema } from '@common/plugins/error-handler';
import { Elysia, t } from 'elysia';
import { ProductModel } from './model';
import { ProductService } from './service';

export const productsModule = new Elysia({
  name: 'module:products',
  prefix: '/api/v1/products',
  detail: { tags: ['Products'] },
})
  .use(authPlugin)
  .get('/', ({ query }) => ProductService.list(query), {
    query: ProductModel.listQuery,
    response: { 200: ProductModel.list, 400: errorSchema },
  })
  .get('/:id', ({ params }) => ProductService.get(params.id), {
    params: ProductModel.params,
    response: { 200: ProductModel.product, 400: errorSchema, 404: errorSchema },
  })
  .post(
    '/',
    async ({ body, user, status }) => status(201, await ProductService.create(user.id, body)),
    {
      auth: true,
      body: ProductModel.create,
      response: { 201: ProductModel.product, 400: errorSchema, 401: errorSchema },
    },
  )
  .patch('/:id', ({ params, body, user }) => ProductService.update(params.id, user.id, body), {
    auth: true,
    params: ProductModel.params,
    body: ProductModel.update,
    response: {
      200: ProductModel.product,
      400: errorSchema,
      401: errorSchema,
      403: errorSchema,
      404: errorSchema,
    },
  })
  .delete(
    '/:id',
    async ({ params, user, status }) => {
      await ProductService.remove(params.id, user.id);
      return status(204, undefined);
    },
    {
      auth: true,
      params: ProductModel.params,
      response: {
        204: t.Void(),
        400: errorSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
      },
    },
  );
