/*global module:false*/

module.exports = function(grunt)
{
  'use strict';

  var buildDir = './build/';

  grunt.initConfig({
    pkg: grunt.file.readJSON('package.json'),
    clean: {
      amd: [buildDir + 'lib-amd'],
      all: buildDir
    },
    simplemocha: {
      src: './test/**/*.js',
      options: {
        checkLeaks: true,
        globals: ['should'],
        ui: 'bdd',
        reporter: 'dot'
      }
    }
  });

  grunt.loadNpmTasks('grunt-contrib-clean');
  grunt.loadNpmTasks('grunt-simple-mocha');

  grunt.registerTask('test', [
    'simplemocha'
  ]);

  // `npm test` runs Grunt in c8 for the coverage report (see .c8rc.json).
  // Do not clean the build directory here: c8 keeps its temporary files there.
  grunt.registerTask('default', [
    'test'
  ]);
};
