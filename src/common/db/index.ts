import { catalog } from './catalog';
import { main } from './main';

/** Every database of the application. Health, shutdown and migrations loop over this list. */
export const databases = { main, catalog };

export const closeDatabases = () =>
  Promise.all(Object.values(databases).map((database) => database.close()));
