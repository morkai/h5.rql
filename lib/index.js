'use strict';

const Term = require('./Term');
const Query = require('./Query');
const Parser = require('./Parser');
const specialTerms = require('./specialTerms');
const valueConverters = require('./valueConverters');

/**
 * @type {Term}
 */
exports.Term = Term;

/**
 * @type {Query}
 */
exports.Query = Query;

/**
 * @type {Parser}
 */
exports.Parser = Parser;

/**
 * @type {Object.<string, function>}
 */
exports.specialTerms = specialTerms;

/**
 * @type {Object.<string, function>}
 */
exports.valueConverters = valueConverters;

/**
 * @type {Parser|null}
 */
exports.parser = null;

/**
 * @param {string} queryString
 * @returns {Query}
 */
exports.parse = function parseQueryStringToRqlQuery(queryString)
{
  if (exports.parser === null)
  {
    exports.parser = new Parser({
      jsonQueryCompatible: true,
      fiqlCompatible: true,
      allowEmptyValues: false,
      allowSlashedArrays: true,
      specialTerms: Object.keys(specialTerms)
    });
  }

  const query = new Query();
  const cachedSpecialTerms = {};

  query.selector = exports.parser.parse(queryString, cachedSpecialTerms);

  for (const specialTerm in cachedSpecialTerms)
  {
    if (Object.prototype.hasOwnProperty.call(cachedSpecialTerms, specialTerm)
      && Object.prototype.hasOwnProperty.call(specialTerms, specialTerm))
    {
      specialTerms[specialTerm](query, specialTerm, cachedSpecialTerms[specialTerm]);
    }
  }

  return query;
};
