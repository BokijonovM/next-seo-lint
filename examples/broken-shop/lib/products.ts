export interface Product {
  slug: string;
  name: string;
  description: string;
  price: string;
  image: string;
}

export const products: Product[] = [
  {
    slug: "speckled-mug",
    name: "Speckled Mug",
    description: "A 350 ml stoneware mug with a speckled oat glaze. Dishwasher safe.",
    price: "28.00",
    image: "/og.png",
  },
  {
    slug: "ramen-bowl",
    name: "Ramen Bowl",
    description: "A deep 900 ml bowl with a wide foot, glazed in matte charcoal.",
    price: "36.00",
    image: "/og.png",
  },
];

export function getProduct(slug: string): Product | undefined {
  return products.find((product) => product.slug === slug);
}
