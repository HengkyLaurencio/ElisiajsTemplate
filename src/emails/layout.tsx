import type { ReactNode } from 'react';
import { Body, Button, Container, Head, Heading, Html, Preview, Text } from 'react-email';

type Props = { title: string; action: string; url: string; children: ReactNode };

export default function Layout({ title, action, url, children }: Props) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{title}</Preview>
      <Body style={{ backgroundColor: '#f4f4f5', fontFamily: 'Arial, sans-serif' }}>
        <Container style={{ backgroundColor: '#ffffff', margin: '32px auto', padding: '32px' }}>
          <Heading style={{ fontSize: '20px' }}>{title}</Heading>
          <Text>{children}</Text>
          <Button
            href={url}
            style={{ backgroundColor: '#18181b', color: '#ffffff', padding: '12px 20px' }}
          >
            {action}
          </Button>
        </Container>
      </Body>
    </Html>
  );
}
