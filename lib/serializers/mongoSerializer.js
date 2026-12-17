// Copyright (c) 2014, Łukasz Walukiewicz <lukasz@walukiewicz.eu>. Some Rights Reserved.
// Licensed under the MIT License <http://opensource.org/licenses/MIT>.
// Part of the h5.rql project <http://lukasz.walukiewicz.eu/p/h5.rql>

'use strict';

exports.fromQuery = serializeRqlToMongo;
exports.fromQuery.Options = MongoSerializerOptions;

/**
 * @constructor
 * @param {object} [options]
 * @param {boolean} [options.compactAnd]
 * @param {boolean} [options.allowWhere]
 * @param {Array.<string>} [options.whitelist]
 * @param {Array.<string>} [options.blacklist]
 */
function MongoSerializerOptions(options)
{
  if (options == null)
  {
    options = {};
  }

  /**
   * @type {boolean}
   */
  this.compactAnd = options.compactAnd === undefined ? true : (options.compactAnd === true);

  /**
   * @type {boolean}
   */
  this.allowWhere = options.allowWhere === true;

  /**
   * @type {function(string): boolean}
   */
  this.isPropertyAllowed = typeof options.isPropertyAllowed === 'function'
    ? options.isPropertyAllowed
    : this.createPropertyFilter(options);
}

/**
 * @private
 * @param {object} options
 * @returns {function(string): boolean}
 */
MongoSerializerOptions.prototype.createPropertyFilter = function(options)
{
  if (Array.isArray(options.whitelist))
  {
    var whitelist = options.whitelist;

    return function(property)
    {
      return whitelist.indexOf(property) !== -1;
    };
  }

  if (Array.isArray(options.blacklist))
  {
    var blacklist = options.blacklist;

    return function(property)
    {
      return blacklist.indexOf(property) === -1;
    };
  }

  return function()
  {
    return true;
  };
};

/**
 * @param {Query} query
 * @param {MongoSerializerOptions} [options]
 * @returns {object}
 */
function serializeRqlToMongo(query, options)
{
  if (!(options instanceof MongoSerializerOptions))
  {
    options = new MongoSerializerOptions(options);
  }

  var mongoQuery = {
    selector: convertTerm(options, query.selector) || {},
    fields: query.fields,
    sort: query.sort,
    limit: query.limit < 1 ? 0 : query.limit,
    skip: query.skip
  };

  if (options.compactAnd && Array.isArray(mongoQuery.selector.$and) && Object.keys(mongoQuery.selector).length === 1)
  {
    mongoQuery.selector = compactQueries(mongoQuery.selector.$and);
  }

  return mongoQuery;
}

/**
 * @param {MongoSerializerOptions} options
 * @param {*} term
 * @returns {object}
 */
function convertTerm(options, term)
{
  /*jshint -W015*/

  if (typeof term !== 'object'
    || term === null
    || typeof term.name !== 'string'
    || !Array.isArray(term.args))
  {
    return null;
  }

  switch (term.name)
  {
    case 'and':
    case 'or':
    case 'nor':
      return convertLogicalOperator(options, term.name, term.args);

    case 'not':
      return convertNotOperator(options, term.args);

    case 'eq':
    case 'ne':
    case 'gt':
    case 'ge':
    case 'lt':
    case 'le':
      return convertComparisonOperator(options, term.name, term.args);

    case 'in':
    case 'nin':
    case 'all':
      if (Array.isArray(term.args[1]) && term.args[1].length > 0)
      {
        return convertComparisonOperator(options, term.name, term.args);
      }

      break;

    case 'exists':
      if (typeof term.args[1] === 'boolean')
      {
        return convertBinaryOperator(options, 'exists', term.args[0], term.args[1]);
      }

      break;

    case 'type':
      if (typeof term.args[1] === 'number')
      {
        return convertBinaryOperator(options, 'type', term.args[0], term.args[1]);
      }

      break;

    case 'mod':
      return convertModOperator(options, term.args);

    case 'where':
      if (options.allowWhere && typeof term.args[0] === 'string')
      {
        return {$where: term.args[0]};
      }

      break;

    case 'regex':
      return convertRegexOperator(options, term.args);

    case 'size':
      if (typeof term.args[1] === 'number')
      {
        return convertBinaryOperator(options, 'size', term.args[0], term.args[1]);
      }

      break;

    case 'elemMatch':
      return convertElemMatchOperator(options, term.args);
  }

  return null;
}

/**
 * Property names come from the user. MongoDB treats a name that starts with `$` as an operator
 * (e.g. `$where` runs JavaScript), so such names are never allowed, regardless of the options.
 * The only exception is `$text`, because it is used for the full-text search and runs no code.
 *
 * @param {MongoSerializerOptions} options
 * @param {string} property
 * @returns {boolean}
 */
function isPropertyAllowed(options, property)
{
  var name = String(property);

  if (name.charAt(0) === '$' && name !== '$text')
  {
    return false;
  }

  return options.isPropertyAllowed(property);
}

/**
 * @param {MongoSerializerOptions} options
 * @param {string} operator
 * @param {string} property
 * @param {*} value
 * @returns {object}
 */
function convertBinaryOperator(options, operator, property, value)
{
  if (Array.isArray(property))
  {
    property = property.join('.');
  }

  if (!isPropertyAllowed(options, property))
  {
    return null;
  }

  var query = {};
  query[property] = {};
  query[property]['$' + operator] = value;

  return query;
}

/**
 * @param {MongoSerializerOptions} options
 * @param {Array} args
 * @returns {object|null}
 */
function convertModOperator(options, args)
{
  if (Array.isArray(args[1])
    && args[1].length === 2
    && typeof args[1][0] === 'number'
    && typeof args[1][1] === 'number')
  {
    return convertBinaryOperator(options, 'mod', args[0], args[1]);
  }

  if (args.length >= 3
    && typeof args[1] === 'number'
    && typeof args[2] === 'number')
  {
    return convertBinaryOperator(options, 'mod', args[0], [args[1], args[2]]);
  }

  return null;
}

/**
 * @param {MongoSerializerOptions} options
 * @param {Array} args
 * @returns {object|null}
 */
function convertRegexOperator(options, args)
{
  if (args.length >= 2 && (typeof args[1] === 'string' || args[1] instanceof RegExp))
  {
    var property = Array.isArray(args[0]) ? args[0].join('.') : args[0];

    if (!isPropertyAllowed(options, property))
    {
      return null;
    }

    var query = convertBinaryOperator(options, 'regex', property, args[1]);

    if (args.length >= 3 && typeof args[2] === 'string')
    {
      query[property].$options = args[2];
    }

    return query;
  }

  return null;
}

/**
 * @param {MongoSerializerOptions} options
 * @param {Array} args
 * @returns {object|null}
 */
function convertElemMatchOperator(options, args)
{
  if (args.length < 2)
  {
    return null;
  }

  var property = Array.isArray(args[0]) ? args[0].join('.') : args[0];

  if (!isPropertyAllowed(options, property))
  {
    return null;
  }

  args = [].concat(args);
  args.shift();

  var query = convertLogicalOperator(options, 'and', args);

  if (query === null)
  {
    return null;
  }

  var elemMatch = compactQueries(query.$and);

  return convertBinaryOperator(options, 'elemMatch', property, elemMatch);
}

/**
 * @param {MongoSerializerOptions} options
 * @param {string} operator
 * @param {Array} args
 * @returns {object|null}
 */
function convertLogicalOperator(options, operator, args)
{
  var queries = [];

  for (var i = 0, l = args.length; i < l; ++i)
  {
    var nested = convertTerm(options, args[i]);

    if (nested !== null)
    {
      queries.push(nested);
    }
  }

  if (queries.length === 0)
  {
    return null;
  }

  var query = {};
  query['$' + operator] = queries;

  return query;
}

/**
 * @param {MongoSerializerOptions} options
 * @param {Array} args
 * @returns {object|null}
 */
function convertNotOperator(options, args)
{
  /*jshint loopfunc:true*/

  var query = {};
  var count = 0;

  for (var i = 0, l = args.length; i < l; ++i)
  {
    var nested = convertTerm(options, args[i]);

    if (nested === null)
    {
      continue;
    }

    Object.keys(nested).forEach(function(property)
    {
      if (property[0] === '$')
      {
        return;
      }

      count += 1;

      if (!query.hasOwnProperty(property))
      {
        query[property] = {};
      }

      var nestedValue = nested[property];

      if (!isOperatorObject(nestedValue, false))
      {
        query[property].$ne = nestedValue;

        return;
      }

      if (!query[property].hasOwnProperty('$not'))
      {
        query[property].$not = {};
      }

      Object.keys(nestedValue).forEach(function(nestedProperty)
      {
        query[property].$not[nestedProperty] = nestedValue[nestedProperty];
      });
    });
  }

  return count === 0 ? null : query;
}

/**
 * @param {MongoSerializerOptions} options
 * @param {string} operator
 * @param {Array} args
 * @returns {object|null}
 */
function convertComparisonOperator(options, operator, args)
{
  if (args.length < 2)
  {
    return null;
  }

  var property = Array.isArray(args[0]) ? args[0].join('.') : args[0];

  if (!isPropertyAllowed(options, property))
  {
    return null;
  }

  var value = args[1];
  var query = {};

  if (operator === 'eq')
  {
    query[property] = value;

    return query;
  }

  if (operator === 'le')
  {
    operator = 'lte';
  }
  else if (operator === 'ge')
  {
    operator = 'gte';
  }

  query[property] = {};
  query[property]['$' + operator] = value;

  return query;
}

/**
 * Merges the specified queries into a single selector. A term that cannot be merged without changing
 * the meaning of the selector is added to the `$and` operator, so no term is ever lost.
 *
 * @param {Array.<object>} queries
 * @returns {object}
 */
function compactQueries(queries)
{
  var selector = {};
  var conflicts = [];

  for (var i = 0, l = queries.length; i < l; ++i)
  {
    compactQuery(selector, conflicts, queries[i]);
  }

  if (conflicts.length > 0)
  {
    if (hasOwn(selector, '$and'))
    {
      conflicts.unshift({$and: selector.$and});
    }

    selector.$and = conflicts;
  }

  return selector;
}

/**
 * @param {object} selector
 * @param {Array.<object>} conflicts
 * @param {object} query
 */
function compactQuery(selector, conflicts, query)
{
  Object.keys(query).forEach(function(property)
  {
    var value = query[property];

    if (canCompactQueryValue(selector, property, value))
    {
      compactQueryValue(selector, property, value);
    }
    else
    {
      var conflict = {};
      conflict[property] = value;

      conflicts.push(conflict);
    }
  });
}

/**
 * @param {object} selector
 * @param {string} property
 * @param {*} value
 * @returns {boolean}
 */
function canCompactQueryValue(selector, property, value)
{
  if (!hasOwn(selector, property) || selector[property] === value)
  {
    return true;
  }

  var current = selector[property];

  if (!isOperatorObject(current, false) || !isOperatorObject(value, false))
  {
    return false;
  }

  return Object.keys(value).every(function(op)
  {
    // The meaning of $regex depends on $options, so two $regex operators are never the same
    return !hasOwn(current, op) || (op !== '$regex' && current[op] === value[op]);
  });
}

/**
 * @param {object} selector
 * @param {string} property
 * @param {*} value
 */
function compactQueryValue(selector, property, value)
{
  if (!isOperatorObject(value, false))
  {
    selector[property] = value;

    return;
  }

  // Copy the operators, so the object from the source query is not modified by the next terms
  if (!hasOwn(selector, property))
  {
    selector[property] = {};
  }

  Object.keys(value).forEach(function(op)
  {
    selector[property][op] = value[op];
  });
}

/**
 * Property names come from the user, so `hasOwnProperty` may be one of them.
 *
 * @param {object} obj
 * @param {string} property
 * @returns {boolean}
 */
function hasOwn(obj, property)
{
  return Object.prototype.hasOwnProperty.call(obj, property);
}

/**
 * @param {object} obj
 * @param {boolean} empty What to return if the specified object is empty.
 * @returns {boolean}
 */
function isOperatorObject(obj, empty)
{
  if (typeof obj !== 'object' || obj === null)
  {
    return false;
  }

  var properties = Object.keys(obj);

  if (properties.length === 0)
  {
    return empty;
  }

  for (var i = 0, l = properties.length; i < l; ++i)
  {
    if (properties[i][0] === '$')
    {
      return true;
    }
  }

  return false;
}
