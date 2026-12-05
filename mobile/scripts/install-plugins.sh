#!/bin/sh
# Community plugins used by the apps. They are installed with @latest because their version numbers
# do not follow Capacitor's; after installing, run `npx cap doctor` and check each one supports Capacitor 8.
set -e
npm install \
  @capacitor-firebase/messaging firebase \
  @capacitor-community/background-geolocation \
  @capacitor-community/speech-recognition \
  @capacitor-community/text-to-speech
npx cap doctor
