// This file is part of Moodle - http://moodle.org/ //
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <http://www.gnu.org/licenses/>.

/**
 * Javascript to initialise the block.
 *
 * @module    block_boasearch/main
 * @copyright 2020 David Herney @ BambuCo
 * @license   http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

define(['jquery', 'core/modal', 'core/modal_events', 'core/templates'],
        function($, Modal, ModalEvents, Templates) {

    // var wwwroot = M.cfg.wwwroot;

    var $errorBox = null;

    $.boasearch = function(el, params) {
        var $boasearch = $(el);
        var $boasearchBox;
        var $boasearchSuggestions = $('<ul class="boasearch-suggestions"></ul>');
        var cacheResults = [];
        var requestObjects = [];
        var startRecord = 0;

        $boasearch.wrap('<span class="boasearch-box"></span>');

        $boasearchBox = $boasearch.parent();
        $boasearchBox.append($boasearchSuggestions);

        $boasearchSuggestions.customReset = function() {
            $boasearchSuggestions.empty();
            $boasearchSuggestions.hide();
            $boasearchSuggestions.data('off', true);
        };

        $boasearchSuggestions.customReset();

        if (params.options) {
            params.options = $.extend({}, $.boasearch.defaults.options, params.options);
        }

        if (params.events) {
            params.events = $.extend({}, $.boasearch.defaults.events, params.events);
        }

        if (params.results) {
            params.results = $.extend({}, $.boasearch.defaults.results, params.results);
        }

        $boasearch.conf = $.extend({}, $.boasearch.defaults, params);

        $boasearch.attr('autocomplete', 'off');

        var ferror = function(txt, level) {
            switch(level) {
                case 'dev':
                    if ($boasearch.conf.debug) {
                        console.log('BoASearch - ' + txt);
                    }
                break;
                default:
                    console.log('BoASearch - ' + txt);
            }
        };

        // Store a reference to the BoASearch object
        $.data(el, "boasearch", $boasearch);

        // Private methods
        var methods = {
            init: function() {
                if (!$boasearch.conf.apiuri) {
                    ferror('Configuration error: You need set the API URI.');
                    return;
                }

                $boasearch.on('keypress', function(event) {
                    if (event.keyCode) {
                        switch(event.keyCode) {
                            case 13: // Enter
                                event.preventDefault();
                                $boasearchSuggestions.customReset();
                                break;
                            case 27: // Escape
                                $boasearchSuggestions.customReset();
                                break;
                            case 38: // Up
                                if (!$boasearchSuggestions.data('off')) {
                                    methods.previousItemMarkup();
                                }
                                break;
                            case 40: // Down
                                if (!$boasearchSuggestions.data('off')) {
                                    methods.nextItemMarkup();
                                }
                                break;
                        }
                    }
                });

                $boasearch.on('keyup', function(event) {
                    var val = $boasearch.val();

                    var specialKeys = [13, 16, 17, 18, 27, 33, 34, 35, 36, 37, 38, 39, 45, 144];
                    if (!$boasearchSuggestions.data('off')) {
                        specialKeys[specialKeys.length] = 40;
                    }

                    if (event.keyCode && specialKeys.indexOf(event.keyCode) == -1) {
                        if (val.length >= $boasearch.conf.options.minLetters) {
                            $boasearch.printSuggestions(val);
                        }
                        else {
                            $boasearchSuggestions.customReset();
                        }
                    }
                    else if (event.keyCode === 13) {
                        $boasearch.search();
                    }
                });

                $boasearchBox.on('focusout', function() {
                    window.setTimeout(function() {
                        $boasearchSuggestions.customReset();
                    }, 100);
                });
            },

            /**
            * Build a suggestion item
            * @param {Object} item the current item data to render
            * @param {string} query the last query submited to the server.
            * */
            getItemMarkup: function(item, query) {
                var text = item.query != '' ? methods.highlightString(item.query, query) : '';

                var $item = $('<li>' + text + '</li>');

                $item.on('click', function(){
                    var $this = $(this);
                    $boasearchSuggestions.customReset();
                    $boasearch.val($this.text());
                });

                return $item;
            },

            highlightString: function(str, query) {
                var n = str.toLowerCase().indexOf(query.toLowerCase());
                if (n >= 0) {
                    var before = str.substr(0, n);
                    var word   = str.substr(n, query.length);
                    var after  = str.substr(n + query.length);

                    str = before + '<em>' + word + '</em>' + after;
                }
                return str;
            },

            nextItemMarkup: function() {
                var $current = $boasearchSuggestions.find('.current');
                var oldposition, newposition;

                if ($current.length < 1) {
                    oldposition = -1;
                }
                else {
                    oldposition = $current.index();
                }

                newposition = oldposition + 1;

                if ($boasearchSuggestions.find('> li').length <= newposition) {
                    newposition = 0;
                }

                $current.removeClass('current');
                var $new = $boasearchSuggestions.children().eq(newposition);

                $new.addClass('current');
                $boasearch.val($new.text());
            },

            previousItemMarkup: function() {
                var $current = $boasearchSuggestions.find('.current');
                var oldposition, newposition;

                if ($current.length < 1) {
                    oldposition = -1;
                }
                else {
                    oldposition = $current.index();
                }

                newposition = oldposition - 1;

                if (newposition < 0) {
                    newposition = $boasearchSuggestions.find('> li').length - 1;
                }

                $current.removeClass('current');
                var $new = $boasearchSuggestions.children().eq(newposition);

                $new.addClass('current');
                $boasearch.val($new.text());
            },

            printItemsMarkup: function(title, data, query) {

                if (data.length > 0) {
                    $.each(data, function(k, item){
                        var $item = methods.getItemMarkup(item, query, k);
                        $boasearchSuggestions.append($item);
                    });

                    $boasearchSuggestions.show();
                    $boasearchSuggestions.data('off', false);
                }
            },

            initSearch: function() {
                if (typeof($boasearch.conf.events.onstart) == 'function') {
                    $boasearch.conf.events.onstart(startRecord > 0);
                }
                else {
                    if ($boasearch.conf.results.target) {
                        $($boasearch.conf.results.target).addClass('loading');
                        if (startRecord === 0) {
                            $($boasearch.conf.results.target).empty();
                        }
                    }
                }
            },

            printResultSearch: function(data) {

                if (typeof($boasearch.conf.events.onfound) == 'function') {
                    $boasearch.conf.events.onfound(data, startRecord);
                }
                else {
                    if ($boasearch.conf.results.target) {
                        var $target = $($boasearch.conf.results.target);
                        $target.removeClass('loading');

                        $.each(data, function(k, item) {
                            var $html = $('<div class="boa-video"></div>');
                            var preview = methods.choosePreview(item);
                            var general = (item.metadata && item.metadata.general) ? item.metadata.general : {};
                            var title = metanone(general.title);
                            var description = metanone(general.description);
                            $html.append('<a href="' + item.about + '"><h5>' + title + '</h5></a>');
                            $html.append('<a href="' + item.about + '"><img src="' + preview + '.img" /></a>');
                            $html.append('<p>' + description + '</p>');

                            $target.append($html);
                        });
                    }
                }
            },

            choosePreview: function(item) {
                if (!item || !item.manifest || typeof item.manifest !== 'object') {
                    return (item && item.about) ? (item.about + '.img?s=128') : '';
                }

                var alternate = item.manifest.alternate;
                var hasAlternate = Array.isArray(alternate) ? alternate.length > 0 :
                        (typeof alternate === 'string' && alternate.length > 0);

                if (hasAlternate && item.manifest.entrypoint) {

                    var alternatebase;
                    var resourceid = String(item.id || '');

                    if (resourceid.indexOf('/content/') >= 0) {
                        alternatebase = resourceid.substr(resourceid.indexOf('/content/') + 9);
                    } else {
                        alternatebase = item.manifest.entrypoint;
                    }

                    var alterpath = item.about + '/!/.alternate/' + alternatebase;
                    var list = Array.isArray(alternate) ? alternate : [alternate];

                    if (list.indexOf('preview.png') >= 0) {
                        return alterpath + '/preview.png';
                    } else if (list.indexOf('thumb.png') >= 0) {
                        return alterpath + '/thumb.png';
                    }
                }

                return item.about + '.img?s=128';
            }
        };

        // Public methods
        $boasearch.printSuggestions = function(query) {

            requestObjects.forEach(function(request) {
                if (request && typeof request.abort === 'function') {
                    request.abort();
                }
            });

            $boasearchSuggestions.customReset();
            requestObjects = [];

            var uri = $boasearch.conf.apiuri || '';
            var resourcesPos = uri.indexOf('/resources');
            if (resourcesPos < 0) {
                ferror('Configuration error: API URI must contain /resources for suggestions.');
                return;
            }
            uri = uri.substr(0, resourcesPos);
            uri += '/queries.json';

            var params = {
                "q": query,
                "(n)": $boasearch.conf.options.suggestionsSize
            };

            if ($boasearch.conf.filters.length > 0) {
                var filters = $boasearch.conf.filters.join(' AND ');
                params.filter = filters;
            }

            // Not for specific catalogues yet.
            var cataloguename = '';
            requestObjects[requestObjects.length] = $.get(uri, params, function(data) {

                if (data.length > 0) {
                    data.sort(function(a, b){
                        return b.size - a.size;
                    });

                    methods.printItemsMarkup(cataloguename, data, query);
                }
            });
        };

        $boasearch.search = function() {

            var currentTime = Date.now();

            var query = $boasearch.val();

            if(query.length < $boasearch.conf.options.minLetters) {
                return false;
            }

            methods.initSearch();

            if (cacheResults[query] && cacheResults[query].timeQuery > (currentTime - $boasearch.conf.options.cacheLife)) {
                methods.printResultSearch(cacheResults[query].data);
                return true;
            }

            cacheResults[query] = {
                timeQuery: currentTime,
                data: []
            };

            var params = {
                "q": query,
                "(n)": $boasearch.conf.options.resultsSize,
                "(s)": startRecord
            };

            if ($boasearch.conf.filters.length > 0) {
                $.each($boasearch.conf.filters, function(k, filter) {
                    if (typeof(filter.value) == 'object') {
                        $.each(filter.value, function(m, val) {
                            params['(meta)[' + filter.meta + '][' + m + ']'] = val;
                        });
                    }
                    else {
                        params['(meta)[' + filter.meta + ']'] = filter.value;
                    }
                });
            }

            $.ajax( {
                url: $boasearch.conf.apiuri,
                data: params,
                dataType: 'json',
                success: function(data) {
                    $boasearchSuggestions.empty();

                    if (typeof data === 'object' && data !== null && !Array.isArray(data) && data.error) {
                        $boasearch.conf.events.onerror(data);
                        data = [];
                    }

                    if (!Array.isArray(data)) {
                        data = [];
                    }

                    if (data.length > 0) {
                        data.sort(function(a, b) {
                            return b.size - a.size;
                        });

                        cacheResults[query].data = data;

                    }

                    methods.printResultSearch(data);
                },
                error: function(xhr) {
                    var payload = {message: getBoasearchString('searchrequestfailed', ''), info: ''};
                    var raw = xhr && xhr.responseText ? xhr.responseText : '';
                    if (raw) {
                        try {
                            payload = $.parseJSON(raw);
                        } catch (e) {
                            payload.info = raw.substr(0, 200);
                        }
                    }
                    $boasearch.conf.events.onerror(payload);
                }
            });

        };

        $boasearch.searchMore = function() {
            startRecord += $boasearch.conf.options.resultsSize;
            $boasearch.search();
        };

        $boasearch.restart = function() {
            startRecord = 0;
        };

        $boasearch.choosePreview = methods.choosePreview;

        //BoA: Initialize
        methods.init();
    };

    //BoA: Default Settings
    $.boasearch.defaults = {
        apiuri: null,
        catalogues: [],
        filters: [],
        options: {
            suggestionsSize: 10,
            resultsSize: 10,
            minLetters: 3,
            cacheLife: 60000 // 60 seconds
        },
        debug: false,
        results: {
            target: null,
            template: null
        },
        events: {
            onstart: null,
            onfound: null,
            onerror: function(error) {
                console.log('BoASearch - search error');
                console.log(error);
                return true;
            }
        }
    };

    //BoA: Plugin Function.
    $.fn.boasearch = function(params, paramval) {
        if (params === undefined) { params = {}; }
        if (typeof params === "object") {
            return this.each(function() {
                new $.boasearch(this, params);
            });
        }
        else {

            var $boasearch;

            if ('data' in this) {
                $boasearch = this.data('boasearch');
            } else {

                if ('data' in $(this)) {
                    $boasearch = $(this).data('boasearch');
                }
            }

            if ($boasearch) {

                switch (params) {
                    case "search": $boasearch.search(); break;
                    case "nextsearch": $boasearch.searchMore(); break;
                    case "option": return $boasearch.conf.options[paramval]; break;
                    case "restart": $boasearch.restart(); break;
                    case "choosePreview": return $boasearch.choosePreview(paramval); break;
                }
            } else {
                console.log('Error in boasearch object');
            }
        }
    };

    /**
     * Return the "none" locale value from a BoA metadata field, or empty string.
     *
     * @param {Object|null|undefined} field Metadata field that may include .none.
     * @returns {string}
     */
    var metanone = function(field) {
        return (field && field.none !== undefined && field.none !== null) ? field.none : '';
    };

    /**
     * Format social score as avg / count, or 0 when missing.
     *
     * @param {Object|null|undefined} social Social payload from BoA.
     * @returns {string|number}
     */
    var safeSocialScore = function(social) {
        var score = (social && social.score && typeof social.score === 'object') ? social.score : {};
        if (score.avg !== undefined && score.avg !== null && score.count) {
            return score.avg + ' / ' + score.count;
        }
        return 0;
    };

    /**
     * Normalize a BoA resource so modal/viewer code can assume safe shapes.
     *
     * @param {Object|null|undefined} data Raw resource payload.
     * @returns {Object}
     */
    var normalizeResource = function(data) {
        if (!data || typeof data !== 'object') {
            data = {};
        }

        if (!data.manifest || typeof data.manifest !== 'object') {
            data.manifest = {};
        }

        if (Array.isArray(data.manifest.alternate)) {
            // Keep as-is.
        } else if (data.manifest.alternate) {
            data.manifest.alternate = [data.manifest.alternate];
        } else {
            data.manifest.alternate = [];
        }

        if (!data.metadata || typeof data.metadata !== 'object') {
            data.metadata = {};
        }
        if (!data.metadata.general || typeof data.metadata.general !== 'object') {
            data.metadata.general = {};
        }

        ['title', 'description', 'keywords'].forEach(function(key) {
            if (!data.metadata.general[key] || typeof data.metadata.general[key] !== 'object') {
                data.metadata.general[key] = {none: ''};
            } else if (data.metadata.general[key].none === null ||
                    data.metadata.general[key].none === undefined) {
                data.metadata.general[key].none = '';
            }
        });

        if (typeof data.metadata.general.keywords.none === 'object' &&
                Array.isArray(data.metadata.general.keywords.none)) {
            data.metadata.general.keywords.none = data.metadata.general.keywords.none.join(', ');
        }

        if (!data.social || typeof data.social !== 'object') {
            data.social = {};
        }
        if (!data.social.score || typeof data.social.score !== 'object') {
            data.social.score = {};
        }

        if (data.id === undefined || data.id === null) {
            data.id = '';
        }
        if (data.about === undefined || data.about === null) {
            data.about = '';
        }

        return data;
    };

    /**
     * Build HTML preview control for a resource.
     *
     * @param {Object} data Normalized resource.
     * @returns {string}
     */
    var chooseview = function(data) {
        var $res;
        var manifest = data.manifest || {};
        var metadata = data.metadata || {};
        var technical = metadata.technical || {};
        var resourceid = String(data.id || '');

        // If it is a external resource.
        if (manifest.conexion_type && manifest.conexion_type == 'external') {
            $res = $('<iframe></iframe>');
            $res.attr('src', manifest.url || '');

            var $reslink = $('<p><a target="_blank"></a></p>');
            $reslink.find('a').attr('href', manifest.url || '').html(manifest.url || '');

            return $res.get(0).outerHTML + $reslink.get(0).outerHTML;
        }

        if (technical.format) {

            if (technical.format.match(/pdf/gi) ||
                    technical.format.match(/html/gi) ||
                    technical.format.match(/tepuy/gi)) {
                $res = $('<iframe></iframe>');
                $res.attr('src', data.about + '/!/').attr('type', technical.format);

            } else {

                var src = '';
                var alternatebase;
                if (resourceid.indexOf('/content/') >= 0) {
                    alternatebase = resourceid.substr(resourceid.indexOf('/content/') + 9);
                } else {
                    alternatebase = manifest.entrypoint || '';
                }

                if (Array.isArray(manifest.alternate) && manifest.alternate.length && manifest.entrypoint) {
                    var alterpath = data.about + '/!/.alternate/' + alternatebase + '/';
                    var name = '';

                    if (technical.format.match(/video/gi) ||
                            technical.format.match(/audio/gi) ||
                            technical.format.match(/image/gi)) {

                        name = manifest.alternate.find(e => /small/g.test(e));

                        if (name) {
                            src = alterpath + name;
                        } else {
                            name = manifest.alternate.find(e => /medium/g.test(e));
                            if (name) {
                                src = alterpath + name;
                            } else {
                                src = data.about + '/!/' + manifest.entrypoint;
                            }
                        }
                    } else {
                        name = manifest.alternate.find(e => /thumb/g.test(e));
                        if (name) {
                            src = alterpath + name;
                        } else {
                            src = manifest.customicon || '';
                        }
                    }
                } else {
                    if (technical.format.match(/video/gi) ||
                            technical.format.match(/audio/gi) ||
                            technical.format.match(/image/gi)) {
                        src = data.about + '/!/';
                    } else {
                        src = manifest.customicon || '';
                    }
                }

                if (technical.format.match(/video/gi)) {
                    $res = $('<video controls><source></source></video>');
                    $res.find('source').attr('src', src).attr('type', technical.format);

                } else if (technical.format.match(/audio/gi)) {
                    $res = $('<audio controls><source></source></audio>');
                    $res.find('source').attr('src', src).attr('type', technical.format);

                } else {
                    $res = $('<img />');
                    $res.attr('src', src).attr('alt', metanone(metadata.general && metadata.general.title));
                }

            }

            return $res.get(0).outerHTML;
        }

        if (manifest.customicon) {
            $res = $('<img />');
            $res.attr('src', manifest.customicon)
                .attr('alt', metanone(metadata.general && metadata.general.title));
            return $res.get(0).outerHTML;
        }

        return '';
    };

    /**
     * Whether the resource can be downloaded from BoA.
     *
     * @param {Object} data Normalized resource.
     * @returns {boolean}
     */
    var isdownloadable = function(data) {
        var manifest = data.manifest || {};
        return !manifest.conexion_type || manifest.conexion_type != 'external';
    };

    /**
     * Return a block language string already loaded for JS, or a fallback.
     *
     * @param {string} key Language string identifier.
     * @param {string} fallback Value used when the string is not available.
     * @returns {string}
     */
    var getBoasearchString = function(key, fallback) {
        var lang = (M.str && M.str.block_boasearch) ? M.str.block_boasearch : {};
        return (key in lang) ? lang[key] : fallback;
    };

    /**
     * Build modal body context from a BoA resource.
     *
     * @param {Object} data Resource payload.
     * @param {Array} socialnetworks Configured networks.
     * @param {string} langcomponent Component for alternate strings.
     * @returns {Object}
     */
    var buildModalContext = function(data, socialnetworks, langcomponent) {
        data = normalizeResource(data);
        data.custom = {};
        data.custom.preview = chooseview(data);
        data.custom.type = (data.metadata.technical && data.metadata.technical.format) ?
                data.metadata.technical.format : '';
        data.custom.score = safeSocialScore(data.social);
        data.custom.downloadable = isdownloadable(data);

        var socialnetworksitems = [];
        $.each(socialnetworks || [], function(i, v) {
            var url = v.url.replace('{url}', encodeURI(data.about + '/!/'));
            url = url.replace('{name}', metanone(data.metadata.general.title));

            socialnetworksitems.push({
                url: url,
                icon: v.icon
            });
        });
        data.custom.socialnetworks = socialnetworksitems;

        data.custom.alternates = [];
        if (Array.isArray(data.manifest.alternate) && data.manifest.entrypoint) {
            $.each(data.manifest.alternate, function(i, alt) {
                if (typeof alt !== 'string') {
                    return;
                }
                var str;
                var strkey = 'alternate_' + alt.substring(0, alt.indexOf('.'));
                var lang = (M.str && M.str[langcomponent]) ? M.str[langcomponent] : {};

                if (strkey in lang) {
                    str = lang[strkey];
                } else {
                    str = alt;
                }

                data.custom.alternates.push({
                    text: str,
                    url: data.about + '/!/.alternate/' + data.manifest.entrypoint + '/' + alt
                });
            });
        }

        return data;
    };

    var showmessage = function(text, type, info, asreturn) {
        type = type ? type : 'error';
        info = info ? info : '';

        var content = $('#boa-tpl-error-item')[0].innerHTML;

        content = content.replace(/{message}/g, text);
        content = content.replace(/{info}/g, info);
        content = content.replace(/{type}/g, type);

        if (asreturn) {
            return content;
        } else {
            if ($errorBox) {
                $errorBox.html(content);
            } else {
                console.log(content);
            }
        }
    };

    var itemcontent = function(item) {

        var content = $('#boa-tpl-item')[0].innerHTML;
        var general = (item.metadata && item.metadata.general) ? item.metadata.general : {};
        var social = item.social || {};

        content = content.replace(/{thumb}/g, item.thumb || '');
        content = content.replace(/{title}/g, metanone(general.title));
        content = content.replace(/{about}/g, item.about || '');
        content = content.replace(/{description}/g, metanone(general.description));
        content = content.replace(/{comments}/g, social.comments !== undefined && social.comments !== null ?
                social.comments : 0);
        content = content.replace(/{score}/g, safeSocialScore(social));
        content = content.replace(/{views}/g, social.views !== undefined && social.views !== null ?
                social.views : 0);

        return content;
    };

    /**
     * Initialise all for the block.
     *
     * @param {string} blockid Block container id.
     * @param {string} boauri BoA API URI.
     * @param {number} pagesize Results page size.
     * @param {Array} socialnetworks Social network items for sharing.
     */
    var init = function(blockid, boauri, pagesize, socialnetworks) {

        pagesize = pagesize ? pagesize : 10;

        $('#' + blockid).each(function() {
            var $_this = $(this);
            var $searchResult = $_this.find('[data-control="search-result"]');
            var $boaSearch = $_this.find('[data-control="search-text"]');

            $errorBox = $_this.find('[data-control="errors-box"]');

            $_this.find('[data-control="search-button"]').on('click', function(){
                $_this.find('> .search-result').empty();
                $boaSearch.boasearch('restart');
                $boaSearch.boasearch('search');
            });

            $boaSearch.boasearch({
                apiuri: boauri,
                catalogues: [],
                filters: [],
                options: {
                    cacheLife: 2000,
                    resultsSize: pagesize
                },
                events: {
                    onstart: function(more) {
                        $searchResult.addClass('loading');
                        $searchResult.show();

                        if (!more) {
                            $searchResult.find('> .boa-content').empty();
                        }
                    },
                    onfound: function(data, start) {

                        $searchResult.removeClass('loading');
                        var $target = $searchResult.find('> .boa-content');

                        if (!Array.isArray(data)) {
                            data = [];
                        }

                        var resultsSize = $boaSearch.boasearch('option', 'resultsSize');

                        if (data.length === 0 || data.length < resultsSize) {
                            $searchResult.find('> button').hide();
                        }
                        else {
                            $searchResult.find('> button').show();
                        }

                        if (start == 0) {
                            $_this.find('[data-control="show-one"]').empty();
                        }

                        if ((!data || data.length === 0) && start == 0) {
                            $target.empty();

                            var content = showmessage(getBoasearchString('noresults', ''), 'error', '', true);

                            $target.append(content);
                            return;
                        }

                        $.each(data, function(k, item) {
                            item = normalizeResource(item);
                            if (item.manifest.conexion_type == 'external') {
                                item.finaluri = item.manifest.url || item.about;
                            }
                            else {
                                item.finaluri = item.about + '/!/';

                                if (item.manifest.entrypoint) {
                                    item.finaluri += item.manifest.entrypoint;
                                }
                            }

                            item.thumb = $boaSearch.boasearch('choosePreview', item);

                            var $item = $(itemcontent(item));
                            $item.appendTo($target);

                            $item.find('[boa-href]').on('click', function() {
                                var $this = $(this);

                                var modalresource = $this.data('modal');

                                if (modalresource) {
                                    modalresource.show();
                                    return;
                                }

                                var about = $this.attr('boa-href');
                                if (!about) {
                                    return;
                                }

                                var titlepromise = $.Deferred();

                                var request = $.get(about)
                                    .then(function(data) {
                                        data = buildModalContext(data, socialnetworks, 'block_boasearch');
                                        titlepromise.resolve(metanone(data.metadata.general.title));

                                        var template = Templates.render('block_boasearch/viewresource', data)
                                            .then(function(html) {
                                                var $html = $(html);

                                                $html.find('[boa-act="rate"]').on('click', function() {
                                                    var $rate = $(this);

                                                    var params = { value: $rate.data('value') };

                                                    $.post(data.about + '/scores', params, function() {})
                                                        .done(function() {
                                                            $html.find('[boa-act="rate"]').
                                                                removeClass('active').each(function(key, element) {
                                                                    var $element = $(element);

                                                                    if ($element.data('value') <= $rate.data('value')) {
                                                                        $element.addClass('active');
                                                                    }
                                                                }
                                                            );
                                                        }
                                                    );

                                                });

                                                return $html;
                                            });

                                        return template.promise();
                                    })
                                    .catch(function() {
                                        titlepromise.resolve('');
                                        return $('<div class="alert alert-danger"></div>')
                                            .text(getBoasearchString('errorloadingresource', ''));
                                    });

                                Modal.create({
                                    title: titlepromise.promise(),
                                    body: request.promise()
                                })
                                .then(function(modal) {
                                    modalresource = modal;
                                    modal.getModal().addClass('block_boasearch-modal');
                                    modal.show();

                                    var root = modal.getRoot();
                                    root.on(ModalEvents.hidden, function() {

                                        // Stop audio and video when close the window.
                                        $(modal.getBody()).find('video').each(function() {
                                            this.pause();
                                        });

                                        $(modal.getBody()).find('audio').each(function() {
                                            this.pause();
                                        });

                                        $(modal.getBody()).find('iframe').each(function() {
                                            var $iframe = $(this);
                                            $iframe.attr('src', 'about:blank');
                                            $this.data('modal', null);
                                        });
                                    });

                                    $this.data('modal', modalresource);
                                });

                            });
                        });
                    },
                    onerror: function(error) {
                        var $target = $errorBox;
                        $target.empty();

                        error = error || {};
                        var $node = showmessage(error.message || getBoasearchString('searchrequestfailed', ''), 'error',
                                error.info || '', true);
                        $target.append($node);

                        $node.find('.btn-close').on('click', function() {
                            $node.remove();
                        });

                        console.log(error);

                        $searchResult.removeClass('loading');
                    }
                }
            });

            $searchResult.find('> button').on('click', function(){
                $boaSearch.boasearch('nextsearch');
            });

        });

    };

    return {
        init: init
    };
});
