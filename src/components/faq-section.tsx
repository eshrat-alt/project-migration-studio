import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { Reveal } from "@/components/reveal";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { publicFaqs } from "@/lib/faqs.functions";

export function FaqSection() {
  const loadFaqs = useServerFn(publicFaqs);
  const { data = [] } = useQuery({
    queryKey: ["public-faqs"],
    queryFn: () => loadFaqs(),
  });

  if (data.length === 0) return null;

  return (
    <section className="mx-auto max-w-4xl px-5 py-16 md:py-24">
      <Reveal>
        <div className="text-center">
          <p className="eyebrow">Good to know</p>
          <h2 className="mt-3 font-display text-4xl font-medium md:text-5xl">
            Frequently Asked Questions
          </h2>
        </div>
        <Accordion type="single" collapsible className="mt-10 divide-y border-y">
          {data.map((faq) => (
            <AccordionItem key={faq.id} value={faq.id} className="border-0">
              <AccordionTrigger className="py-5 text-left text-lg font-medium hover:text-gold-deep">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="pb-5 text-base leading-relaxed text-muted-foreground">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Reveal>
    </section>
  );
}
