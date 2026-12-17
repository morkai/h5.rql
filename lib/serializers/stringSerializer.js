'use strict';

const specialTerms = require('../specialTerms');
const specialOperators = require('../specialOperators');
const autoConvertedMap = require('../autoConvertedMap');

exports.fromQuery = serializeRqlToString;

/**
 * @param {Query} query
 * @param {object} [options]
 * @param {boolean} [options.doubleEncode]
 * @returns {string}
 */
function serializeRqlToString(query, options)
{
  const rqlString = [];
  const encode = options && options.doubleEncode ? doubleEncodeString : encodeString;

  pushFields(rqlString, query.fields);
  pushSort(rqlString, query.sort);
  pushLimit(rqlString, query.limit, query.skip);
  pushSelector(rqlString, encode, query.selector);

  return rqlString.join('').slice(1);
}

/**
 * @param {Array.<string>} rqlString
 * @param {Object.<string, boolean>} fields
 */
function pushFields(rqlString, fields)
{
  const names = Object.keys(fields);

  if (names.length === 0)
  {
    return;
  }

  rqlString.push(
    fields[names[0]] ? '&select(' : '&exclude(',
    names.join(','),
    ')'
  );
}

/**
 * @param {Array.<string>} rqlString
 * @param {Object.<string, number>} sort
 */
function pushSort(rqlString, sort)
{
  const names = Object.keys(sort);
  const namesCount = names.length;

  if (namesCount === 0)
  {
    return;
  }

  rqlString.push('&sort(');

  for (let i = 0; i < namesCount; ++i)
  {
    const field = names[i];

    if (sort[field] === -1)
    {
      rqlString.push('-');
    }

    rqlString.push(field);

    if (i < namesCount - 1)
    {
      rqlString.push(',');
    }
  }

  rqlString.push(')');
}

/**
 * @param {Array.<string>} rqlString
 * @param {number} limit
 * @param {number} skip
 */
function pushLimit(rqlString, limit, skip)
{
  if (limit === -1)
  {
    return;
  }

  rqlString.push('&limit(', limit);

  if (skip !== 0)
  {
    rqlString.push(',', skip);
  }

  rqlString.push(')');
}


/**
 * @param {Array.<string>} rqlString
 * @param {function} encode
 * @param {Object.<string, object>} selector
 */
function pushSelector(rqlString, encode, selector)
{
  const argCount = selector.args.length;

  if (argCount === 0)
  {
    return;
  }

  if (selector.name === 'and')
  {
    for (let i = 0; i < argCount; ++i)
    {
      const selectorArg = selector.args[i];

      if (Object.prototype.hasOwnProperty.call(specialTerms, selectorArg.name))
      {
        continue;
      }

      rqlString.push('&');

      pushTerm(rqlString, encode, selectorArg, argCount, true);
    }
  }
  else
  {
    rqlString.push('&');

    pushTerm(rqlString, encode, selector, argCount, true);
  }
}

/**
 * @param {Array.<string>} rqlString
 * @param {function} encode
 * @param {*} term
 * @param {number} parentArgCount
 * @param {boolean} [root]
 */
function pushTerm(rqlString, encode, term, parentArgCount, root)
{
  if (Array.isArray(term))
  {
    pushArray(rqlString, encode, term);

    return;
  }

  if (term === null
    || typeof term !== 'object'
    || typeof term.name !== 'string'
    || !Array.isArray(term.args))
  {
    pushValue(rqlString, encode, term);

    return;
  }

  if (Object.prototype.hasOwnProperty.call(specialOperators, term.name) && term.args.length > 1)
  {
    pushTerm(rqlString, encode, term.args[0], 0);
    rqlString.push(specialOperators[term.name]);
    pushTerm(rqlString, encode, term.args[1], 0);

    return;
  }

  let conjunction = ',';

  if (term.name === 'and')
  {
    conjunction = '&';
  }
  else if (term.name === 'or' && root !== true)
  {
    conjunction = '|';
  }

  pushTermWithArgs(rqlString, encode, conjunction, term, parentArgCount);
}

/**
 * @param {Array.<string>} rqlString
 * @param {function} encode
 * @param {string} conjunction
 * @param {object} term
 * @param {number} parentArgCount
 */
function pushTermWithArgs(rqlString, encode, conjunction, term, parentArgCount)
{
  const argCount = term.args.length;

  if (conjunction === ',')
  {
    rqlString.push(term.name, '(');
  }
  else if (parentArgCount !== 1)
  {
    rqlString.push('(');
  }

  for (let i = 0; i < argCount; ++i)
  {
    pushTerm(rqlString, encode, term.args[i], argCount);

    if (i < argCount - 1)
    {
      rqlString.push(conjunction);
    }
  }

  if (conjunction === ',' || parentArgCount !== 1)
  {
    rqlString.push(')');
  }
}

/**
 * @param {Array.<string>} rqlString
 * @param {function} encode
 * @param {Array} array
 */
function pushArray(rqlString, encode, array)
{
  rqlString.push('(');

  for (let i = 0, l = array.length; i < l; ++i)
  {
    pushTerm(rqlString, encode, array[i], l);

    if (i < l - 1)
    {
      rqlString.push(',');
    }
  }

  rqlString.push(')');
}

/**
 * @param {Array.<string>} rqlString
 * @param {function} encode
 * @param {*} value
 */
function pushValue(rqlString, encode, value)
{
  switch (typeof value)
  {
    case 'undefined':
      rqlString.push('undefined');
      break;

    case 'boolean':
      rqlString.push(value ? 'true' : 'false');
      break;

    case 'number':
      rqlString.push(value.toString(10));
      break;

    case 'object':
      pushObjectValue(rqlString, encode, value);
      break;

    default:
    {
      if (value.length === 0)
      {
        rqlString.push('string:');
      }
      else if (!isNaN(+value))
      {
        rqlString.push('string:', value.toString());
      }
      else if (Object.prototype.hasOwnProperty.call(autoConvertedMap, value))
      {
        rqlString.push('string:', value);
      }
      else
      {
        rqlString.push(encode(value));
      }

      break;
    }
  }
}

/**
 * @param {Array.<string>} rqlString
 * @param {function} encode
 * @param {?Object} value
 */
function pushObjectValue(rqlString, encode, value)
{
  if (value === null)
  {
    rqlString.push('null');
  }
  else if (value instanceof Date)
  {
    rqlString.push('epoch:', value.getTime().toString());
  }
  else if (value instanceof RegExp)
  {
    let pattern = value.toString();
    const modPos = pattern.lastIndexOf('/');

    if (pattern.slice(modPos + 1) === '')
    {
      pattern = pattern.slice(1, modPos);
    }

    rqlString.push('re:', encode(pattern));
  }
  else if (typeof value.convertToRqlValue === 'function')
  {
    rqlString.push(value.convertToRqlValue(encode));
  }
  else
  {
    rqlString.push(encode(value.toString()));
  }
}

/**
 * @param {string} str
 * @returns {string}
 */
function encodeString(str)
{
  str = encodeURIComponent(str);

  if (/[()]/.test(str))
  {
    str = str.replace(/\(/g, '%28').replace(/\)/g, '%29');
  }

  return str;
}

/**
 * @param {string} str
 * @returns {string}
 */
function doubleEncodeString(str)
{
  return encodeString(encodeString(str));
}
