/** Every page of the site and its address. */

import { useRouteError, type RouteObject } from "react-router-dom";

import { Empty, Missing } from "./components/parts";
import { Shell } from "./components/Shell";
import { labelAt } from "./lib/address";
import AddressPage from "./routes/Address";
import Auctions from "./routes/Auctions";
import Holder from "./routes/Holder";
import Home from "./routes/Home";
import MyNames from "./routes/MyNames";
import NamePage from "./routes/Name";
import Offers from "./routes/Offers";
import Statistics from "./routes/Statistics";

function Broken() {
  const error = useRouteError();
  console.error(error);
  return (
    <div className="band page">
      <Empty page title="This page could not be shown" actions={<button type="button" className="button compact" onClick={() => location.reload()}>Reload</button>}>
        Reload the page to try again.
      </Empty>
    </div>
  );
}

/** Every plain word can be a name, so the other addresses have a hyphen or a slash. */
const routes: RouteObject[] = [{
  element: <Shell />,
  children: [{
    errorElement: <Broken />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/my-names", element: <MyNames /> },
      { path: "/name-auctions", element: <Auctions /> },
      { path: "/name-offers", element: <Offers /> },
      { path: "/name-statistics", element: <Statistics /> },
      { path: "/holder/:address", element: <Holder /> },
      { path: "/:name", element: <NamePage /> },
      { path: "*", element: <Missing /> }
    ]
  }]
}];

/** The pages at a host: the whole site, or the one page of a name at its own address. */
export function routesAt(host: string): RouteObject[] {
  const label = labelAt(host);
  return label === null ? routes : [{ path: "*", element: <AddressPage label={label} />, errorElement: <Broken /> }];
}
