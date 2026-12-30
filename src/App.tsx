import { Head } from "@solidjs/meta";
import { createRouter, defineRoutes } from "@solidjs/router";
import { Loading } from "solid-js";
import { AppShell } from "~/components/AppShell";
import AboutPage from "~/routes/About";
import AdminPage from "~/routes/Admin";
import ArticlePage from "~/routes/Article";
import ExplorePage from "~/routes/Explore";
import FederationPage from "~/routes/Federation";
import Home from "~/routes/Home";
import PipelinePage from "~/routes/Pipeline";
import "~/styles/app.css";

const routes = defineRoutes([
  { path: "/", component: Home },
  { path: "/about", component: AboutPage },
  { path: "/admin", component: AdminPage },
  { path: "/wiki/:slug", component: ArticlePage },
  { path: "/explore", component: ExplorePage },
  { path: "/federation", component: FederationPage },
  { path: "/pipeline", component: PipelinePage },
  { path: "*all", component: Home },
]);

const Router = createRouter({ routes });

export default function App() {
  return (
    <Head>
      <Router>
        {(props) => (
          <AppShell>
            <Loading
              fallback={
                <div class="mswiki-container py-10 space-y-6">
                  <div class="mswiki-skel h-9 w-64" />
                  <div class="mswiki-skel h-5 w-96 max-w-full" />
                  <div class="mswiki-skel h-64 w-full" />
                </div>
              }
            >
              {props.children}
            </Loading>
          </AppShell>
        )}
      </Router>
    </Head>
  );
}
