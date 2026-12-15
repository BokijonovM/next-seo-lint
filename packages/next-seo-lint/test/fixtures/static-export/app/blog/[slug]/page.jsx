export const generateStaticParams = () => [{ slug: "a" }];
export const metadata = { title: "Post", description: "A post.", alternates: { canonical: "/blog/missing" } };

export default function Post() {
  return <h1>Post</h1>;
}
