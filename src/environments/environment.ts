/** Sin public/lab-config.json se usan los emuladores. main.ts lo sustituye al arrancar. */
export const environment = {
  emulators: true,
  firebase: { projectId: 'demo-lab', apiKey: 'demo', appId: 'demo', messagingSenderId: '1', vapidKey: '' },
};
