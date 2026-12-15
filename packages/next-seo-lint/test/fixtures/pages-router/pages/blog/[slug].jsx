import Head from "next/head";

export const getStaticPaths = () => ({ paths: ["/blog/one", "/blog/two"], fallback: false });
export const getStaticProps = ({ params }) => ({ props: { slug: params.slug } });

export default function Post({ slug }) {
  return (
    <main>
      <Head>
        <title>Post</title>
        <meta name="description" content={`Post ${slug}`} />
        <meta property="og:image" content="https://guides.example/docs/og.png" />
      </Head>
      <h1>Post {slug}</h1>
    </main>
  );
}
