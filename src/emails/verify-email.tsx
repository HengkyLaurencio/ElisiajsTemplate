import Layout from './layout';

export default function VerifyEmail({ url }: { url: string }) {
  return (
    <Layout title="Verify your email" action="Verify email" url={url}>
      Confirm this address to finish setting up your account.
    </Layout>
  );
}
