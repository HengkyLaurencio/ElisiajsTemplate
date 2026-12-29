import Layout from './layout';

export default function ResetPassword({ url }: { url: string }) {
  return (
    <Layout title="Reset your password" action="Reset password" url={url}>
      This link expires in one hour. If you did not ask for a reset, ignore this email.
    </Layout>
  );
}
