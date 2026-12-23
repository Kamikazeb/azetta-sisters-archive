/** schema.org structured data. "<" is escaped so content can never close the script element. */
export default function JsonLd({ data }: { data: object | object[] }) {
  const doc = Array.isArray(data) ? { "@context": "https://schema.org", "@graph": data } : { "@context": "https://schema.org", ...data };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(doc).replace(/</g, "\\u003c") }} />;
}
