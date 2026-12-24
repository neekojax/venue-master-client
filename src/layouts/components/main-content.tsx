import { Outlet, useMatches } from "react-router-dom";
import { Layout } from "antd";
import { SlideFade } from "@/components/slide-fade";

export default function Content() {
  const matches = useMatches();
  const currRouter = matches.at(-1);
  return (
    <Layout.Content className="min-h-[calc(100vh-var(--app-header-height))] p-4 overflow-hidden">
      <SlideFade key={currRouter!.pathname}>
        <Outlet />
      </SlideFade>
    </Layout.Content>
  );
}
