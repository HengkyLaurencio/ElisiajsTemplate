import { authPlugin } from '@common/plugins/auth';
import { errorSchema } from '@common/plugins/error-handler';
import { Elysia, t } from 'elysia';
import { PostModel } from './model';
import { PostService } from './service';

export const postsModule = new Elysia({
  name: 'module:posts',
  prefix: '/api/v1/posts',
  detail: { tags: ['Posts'] },
})
  .use(authPlugin)
  .get('/', ({ query }) => PostService.list(query), {
    query: PostModel.listQuery,
    response: { 200: PostModel.list, 400: errorSchema },
  })
  .get('/:id', ({ params }) => PostService.get(params.id), {
    params: PostModel.params,
    response: { 200: PostModel.post, 400: errorSchema, 404: errorSchema },
  })
  .post(
    '/',
    async ({ body, user, status }) => status(201, await PostService.create(user.id, body)),
    {
      auth: true,
      body: PostModel.create,
      response: { 201: PostModel.post, 400: errorSchema, 401: errorSchema },
    },
  )
  .patch('/:id', ({ params, body, user }) => PostService.update(params.id, user.id, body), {
    auth: true,
    params: PostModel.params,
    body: PostModel.update,
    response: {
      200: PostModel.post,
      400: errorSchema,
      401: errorSchema,
      403: errorSchema,
      404: errorSchema,
    },
  })
  .delete(
    '/:id',
    async ({ params, user, status }) => {
      await PostService.remove(params.id, user.id);
      return status(204, undefined);
    },
    {
      auth: true,
      params: PostModel.params,
      response: {
        204: t.Void(),
        400: errorSchema,
        401: errorSchema,
        403: errorSchema,
        404: errorSchema,
      },
    },
  );
