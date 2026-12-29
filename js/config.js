/* config.js: the Firebase project that phone sign-in and saved work use. SETUP.md says where to find these values.
   They name the project and are not secret: firestore.rules is what keeps each person's work private.
   While apiKey is empty the app works as before, and keeps work on this device only. */
window.DA_CONFIG = {
  firebase: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    appId: ''
  },
  /* the country chosen first when someone signs in */
  country: 'KH'
};
